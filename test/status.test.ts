import { expect, test } from "bun:test";
import { runProbe, statusJson } from "../src/status.ts";
import { d1 } from "./d1.ts";


let pushes: { title: string; priority: string; body: string }[] = [];
let pushDown = false;
let world = { rpc: 200 as number | "timeout", height: 100, healthz: 200 as number | "throw", seenAuth: "", calls: 0 };
globalThis.fetch = (async (url: string, init: any) => {
  if (url.startsWith("https://ntfy.test/")) {
    if (pushDown) throw new Error("ntfy down");
    pushes.push({ title: init.headers.title, priority: init.headers.priority, body: init.body });
    return new Response("{}", { status: 200 });
  }
  if (url.endsWith("/healthz")) {
    if (world.healthz === "throw") throw new Error("t");
    return new Response("x", { status: world.healthz });
  }
  world.calls++;
  world.seenAuth = init.headers.authorization;
  if (world.rpc === "timeout") { const e = new Error("t"); e.name = "TimeoutError"; throw e; }
  return new Response(JSON.stringify({ height: world.height, status: "OK", untrusted: false }), { status: world.rpc, headers: { "cf-ray": "8abc-FRA" } });
}) as any;
globalThis.setTimeout = ((f: () => void) => { f(); return 0; }) as any;

test("states, incidents, idempotency, gaps, stale, auth", async () => {
  const DB = d1();
  const env = { DB, MONITOR_TOKEN: "sub_test" } as any;
  const T0 = 29000000; // minute index, multiple of 10
  const at = (m: number) => (T0 + m) * 60000 + 1234;
  await runProbe(env, at(0));
  expect(world.seenAuth).toBe("Basic " + btoa("sub_test:x"));
  await runProbe(env, at(0)); // same minute again: no new row, no double count
  world.height = 101; await runProbe(env, at(1));
  world.rpc = 502; await runProbe(env, at(2)); await runProbe(env, at(3));
  // gap: minutes 4-5 not measured, still down at 6 -> same incident
  world.rpc = "timeout"; await runProbe(env, at(6));
  world.rpc = 200; world.height = 102; world.healthz = 503; await runProbe(env, at(7));
  world.healthz = 200; await runProbe(env, at(8));
  world.rpc = 401; await runProbe(env, at(9));
  world.rpc = 200; world.height = 103;
  await runProbe(env, at(10));
  for (let m = 11; m <= 80; m++) await runProbe(env, at(m)); // height frozen at 103 since minute 10
  const st = (m: number) => (DB.raw.query("SELECT state, reason FROM probes WHERE ts = ?").get(T0 + m) as any);
  expect(DB.raw.query("SELECT COUNT(*) n FROM probes WHERE ts = ?").get(T0) as any).toEqual({ n: 1 });
  expect(st(2)).toEqual({ state: "down", reason: "http_502" });
  expect(st(6)).toEqual({ state: "down", reason: "timeout" });
  expect(st(7).state).toBe("degraded");
  expect(st(9).state).toBe("auth");
  expect(st(69).state).toBe("up");
  expect(st(70).state).toBe("stale");
  const inc = DB.raw.query("SELECT start-? s, end-? e, state, minutes, open FROM incidents ORDER BY start").all(T0, T0) as any[];
  expect(inc).toEqual([
    { s: 2, e: 6, state: "down", minutes: 3, open: 0 },
    { s: 7, e: 7, state: "degraded", minutes: 1, open: 0 },
    { s: 70, e: 80, state: "stale", minutes: 11, open: 1 },
  ]);
  const j = await (await statusJson(env)).json() as any;
  const k = Date.parse(j.generated_at) / 60000 - T0; // minute of the last summary
  expect(k).toBeGreaterThanOrEqual(71);
  const w = j.windows["24h"];
  expect(w.down).toBe(3); expect(w.auth).toBe(1); expect(w.measured_minutes).toBe(k + 1 - 2);
  expect(w.expected_minutes).toBe(k + 1);
  expect(w.availability).toBeCloseTo((k - 2 - 3) / (k - 2), 6);
  expect(j.windows["7d"].measured_minutes).toBe(k - 1);
  expect(j.incidents.map((i: any) => i.state)).toEqual(["stale", "down"]);
  expect(j.incidents[0].ongoing).toBe(true);
  expect(j.last_probe.state).toBe("stale");
  expect(JSON.stringify(j)).not.toContain("sub_test");
});

test("healthz failure is degraded, flapping is rate-limited, failed batch leaves no row", async () => {
  world = { rpc: 200, height: 500, healthz: 200, seenAuth: "", calls: 0 };
  const DB = d1();
  const env = { DB, MONITOR_TOKEN: "sub_test" } as any;
  const T0 = 29100000;
  const at = (m: number) => (T0 + m) * 60000;
  await runProbe(env, at(0));
  world.healthz = "throw"; world.calls = 0; world.height++;
  await runProbe(env, at(1));
  expect(world.calls).toBe(2); // retried
  expect(DB.raw.query("SELECT state, reason FROM probes WHERE ts = ?").get(T0 + 1)).toEqual({ state: "degraded", reason: "healthz_timeout" });
  world.healthz = 502; world.height++;
  await runProbe(env, at(2));
  expect((DB.raw.query("SELECT reason FROM probes WHERE ts = ?").get(T0 + 2) as any).reason).toBe("healthz_502");

  // up/degraded every minute for an hour: summaries at most every 5 minutes
  let summaries = 0;
  const orig = DB.batch;
  DB.batch = async (ss: any[]) => { summaries += ss.length === 2 ? 1 : 0; return orig(ss); };
  for (let m = 3; m < 63; m++) { world.healthz = m % 2 ? 503 : 200; world.height++; await runProbe(env, at(m)); }
  expect(summaries).toBeLessThanOrEqual(12);
  expect(summaries).toBeGreaterThanOrEqual(6);

  // a batch that fails records nothing, and the same minute can be re-run
  DB.batch = async () => { throw new Error("d1 down"); };
  await expect(runProbe(env, at(63))).rejects.toThrow();
  expect(DB.raw.query("SELECT COUNT(*) n FROM probes WHERE ts = ?").get(T0 + 63)).toEqual({ n: 0 });
  DB.batch = orig;
  await runProbe(env, at(63));
  expect(DB.raw.query("SELECT COUNT(*) n FROM probes WHERE ts = ?").get(T0 + 63)).toEqual({ n: 1 });
  const day = DB.raw.query("SELECT up + degraded + stale + down + auth n FROM daily").get() as any;
  expect(day.n).toBe(64);
});

test("ntfy: one alert per incident at its threshold, retried on failure, one recovery for the whole outage", async () => {
  const DB = d1();
  const env = { DB, MONITOR_TOKEN: "sub_test", NTFY_URL: "https://ntfy.test/topic" } as any;
  const T0 = 29100000;
  const at = (m: number) => (T0 + m) * 60000;
  pushes = []; pushDown = false;
  world = { rpc: 200, height: 500, healthz: 200, seenAuth: "", calls: 0 };
  await runProbe(env, at(0));
  world.rpc = 502;
  await runProbe(env, at(1)); await runProbe(env, at(2));
  expect(pushes.length).toBe(0); // 2 minutes: below the threshold
  pushDown = true; await runProbe(env, at(3)); // threshold reached, send fails
  expect(pushes.length).toBe(0);
  pushDown = false; await runProbe(env, at(4)); // retried
  expect(pushes.map((p) => [p.title, p.priority])).toEqual([["mnr relay down", "urgent"]]);
  expect(pushes[0].body).toContain("is DOWN since");
  expect(pushes[0].body).toContain("http_502");
  for (let m = 5; m <= 9; m++) await runProbe(env, at(m));
  expect(pushes.length).toBe(1); // once per incident
  // the outage turns into degraded (a new incident): no alert before 15 minutes
  world.rpc = 200; world.height = 501; world.healthz = 503;
  for (let m = 10; m <= 20; m++) await runProbe(env, at(m));
  expect(pushes.length).toBe(1);
  world.healthz = 200; world.height = 502; await runProbe(env, at(21));
  expect(pushes.map((p) => p.title)).toEqual(["mnr relay down", "mnr relay recovered"]);
  expect(pushes[1].body).toContain("after 20 min");
  await runProbe(env, at(22));
  expect(pushes.length).toBe(2); // no second recovery

  // monitor token refused: alert on the third minute, once
  world.rpc = 401;
  for (let m = 23; m <= 28; m++) await runProbe(env, at(m));
  expect(pushes.slice(2).map((p) => p.title)).toEqual(["mnr monitor blind"]);
  world.rpc = 200; world.height = 503; await runProbe(env, at(29));
  expect(pushes.slice(3).map((p) => p.title)).toEqual(["mnr relay recovered"]);
});

test("ntfy: no URL, no pushes", async () => {
  const DB = d1();
  pushes = [];
  world = { rpc: 502, height: 500, healthz: 200, seenAuth: "", calls: 0 };
  for (let m = 0; m <= 5; m++) await runProbe({ DB, MONITOR_TOKEN: "sub_test" } as any, (29200000 + m) * 60000);
  expect(pushes.length).toBe(0);
});
