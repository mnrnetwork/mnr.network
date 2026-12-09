import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { marked } from "marked";

// Configure marked with GitHub Flavored Markdown
marked.setOptions({
  gfm: true,
  breaks: false,
});

interface DocMeta {
  id: string;
  route: string;
  sourceFile?: string;
  title: string;
  navTitle: string;
  badge?: string;
  description: string;
  /** Engineering plans rendered from the code repo: which `## N.` sections
   *  are public. Everything else (schedules, budgets, decisions) is dropped. */
  plan?: PlanFilter;
  hiddenFromTabs?: boolean;
  category?: string;
  howToSteps?: { name: string; text: string }[];
  keywords?: string[];
  featured?: boolean;
  ogImage?: string;
}

interface PlanFilter {
  /** Path in the code repo, relative to this repo's parent. */
  upstream: string;
  /** Section numbers to keep, by their `## N.` heading. */
  keepSections: number[];
  /** Intro shown above the rendered plan. */
  lead: string;
  /** Lines matching any of these are dropped (people, tenants, internal refs). */
  dropLineIf?: RegExp[];
  /** Phrase rewrites so the text reads for the public, not for the team. */
  replace?: [RegExp, string][];
  /** Rewrites applied to the vendored copy itself when it is refreshed from
   *  the code repo, so a rebuild cannot reintroduce retired public copy. */
  vendorReplace?: [RegExp, string][];
}

const DOCS: DocMeta[] = [
  {
    id: "hub",
    route: "/docs/",
    title: "Monero RPC Proxy Documentation & Guides",
    navTitle: "Overview",
    description:
      "How mnr verifies Monero RPC, multi-node consensus, public node rules, method policy, wallet setup guides, and roadmap.",
  },
  {
    id: "how-it-works",
    route: "/docs/how-it-works/",
    sourceFile: "content/how-it-works.md",
    title: "How mnr Works: Verified Monero RPC Proxy & Quorum Consensus",
    navTitle: "How it works",
    badge: "Live",
    description:
      "What the verified proxy checks, the seven rules it follows toward public Monero nodes, how the upstream pool is ranked, and how to connect a wallet.",
  },
  {
    id: "connect-wallets",
    route: "/docs/connect-wallets/",
    sourceFile: "content/connect-wallets.md",
    title: "Connect a Monero wallet to mnr",
    navTitle: "Connect a wallet",
    badge: "Guide",
    description:
      "Step-by-step settings for Feather, Cake Wallet, Monero GUI, Monerujo, Ripley Terminal, monero-wallet-cli and monero-wallet-rpc with verification details.",
    keywords: ["wallet", "remote node", "digest auth", "tokens", "feather", "cake", "gui", "monerujo", "ripley", "ripleyos", "terminal", "cli", "tor", "i2p", "onion"],
  },
  {
    id: "privacy",
    route: "/docs/privacy/",
    sourceFile: "content/privacy.md",
    title: "Monero RPC Privacy Guarantees & Public Node Risks",
    navTitle: "Privacy",
    badge: "Reference",
    description:
      "What mnr changes about your privacy as a Monero remote node: what a node can see, which queries stay on our own node, and where no proxy can help you.",
    keywords: ["privacy", "public node", "spy nodes", "monero.fail", "outputs", "key images", "tor", "own node", "advisory", "ip"],
  },
  {
    id: "wallet-feather",
    route: "/docs/wallets/feather/",
    sourceFile: "content/wallets/feather.md",
    title: "Connect Feather Wallet to mnr",
    navTitle: "Feather Wallet",
    badge: "Wallet Guide",
    category: "Wallets",
    description:
      "Step-by-step setup for Feather Wallet with mnr, HTTP Digest token authentication, native Tor onion routing, and verification status checks.",
    hiddenFromTabs: true,
    featured: true,
    keywords: ["feather", "feather wallet", "desktop", "tails", "tor", "onion", "digest auth", "custom node", "ssl", "port 443"],
    howToSteps: [
      { name: "Obtain an mnr token", text: "Generate an anonymous access token at mnr.network/get-token/." },
      { name: "Open Node settings", text: "In Feather, go to Settings → Node and click Add node." },
      { name: "Enter custom node URI", text: "In the Add custom node(s) box, paste <token>:x@rpc.mnr.network:443 (or the onion address for Tor)." },
      { name: "Connect and sync", text: "Click OK, select the custom node, and click Apply to begin verified blockchain synchronization." },
    ],
  },
  {
    id: "wallet-cake",
    route: "/docs/wallets/cake-wallet/",
    sourceFile: "content/wallets/cake-wallet.md",
    title: "Connect Cake Wallet to mnr",
    navTitle: "Cake Wallet",
    badge: "Wallet Guide",
    category: "Wallets",
    description:
      "How to connect Cake Wallet on iOS and Android to mnr with SSL encryption, HTTP Digest token login, and mobile Tor routing.",
    hiddenFromTabs: true,
    featured: true,
    keywords: ["cake", "cake wallet", "ios", "android", "mobile", "tor", "onion", "digest auth", "node settings", "ssl", "port 443"],
    howToSteps: [
      { name: "Obtain an mnr token", text: "Generate an access token on mnr.network/get-token/." },
      { name: "Open Node settings", text: "In Cake Wallet, navigate to Settings → Connection and sync → Nodes." },
      { name: "Add mnr node", text: "Tap Add node, set address to rpc.mnr.network, port to 443, and toggle Use SSL to On." },
      { name: "Enter Login token", text: "Paste your token into the Login field and enter x into Password." },
      { name: "Save and activate", text: "Save the node and select it as your active remote node." },
    ],
  },
  {
    id: "wallet-gui",
    route: "/docs/wallets/monero-gui/",
    sourceFile: "content/wallets/monero-gui.md",
    title: "Connect Monero GUI Wallet to mnr",
    navTitle: "Monero GUI",
    badge: "Wallet Guide",
    category: "Wallets",
    description:
      "Configure the official Monero GUI desktop wallet to use mnr as a verified remote node with Daemon SSL and Tor SOCKS5 proxy support.",
    hiddenFromTabs: true,
    featured: true,
    keywords: ["monero gui", "gui", "official wallet", "desktop", "remote node", "daemon ssl", "socks5", "tor", "port 443"],
    howToSteps: [
      { name: "Obtain an mnr token", text: "Generate a token on mnr.network/get-token/." },
      { name: "Open Node settings", text: "Go to Settings → Node and choose Remote node." },
      { name: "Enter connection details", text: "Set address to rpc.mnr.network, port to 443, and check Use SSL." },
      { name: "Enter Daemon username", text: "Set Daemon username to your token and Daemon password to x." },
      { name: "Connect", text: "Click Connect and wait for the bottom-left status icon to turn green." },
    ],
  },
  {
    id: "wallet-monerujo",
    route: "/docs/wallets/monerujo/",
    sourceFile: "content/wallets/monerujo.md",
    title: "Connect Monerujo (Android) to mnr",
    navTitle: "Monerujo",
    badge: "Wallet Guide",
    category: "Wallets",
    description:
      "Step-by-step connection guide for Monerujo on Android, automatic port 443 SSL enforcement, and NetCipher / Orbot Tor integration.",
    hiddenFromTabs: true,
    featured: true,
    keywords: ["monerujo", "android", "f-droid", "mobile", "orbot", "netcipher", "tor", "onion", "remote node", "port 443"],
    howToSteps: [
      { name: "Obtain an mnr token", text: "Get your token on mnr.network/get-token/." },
      { name: "Open Node manager", text: "Open Monerujo and tap the menu → Nodes." },
      { name: "Add custom node", text: "Tap + and enter Host: rpc.mnr.network, Port: 443." },
      { name: "Enter Username", text: "Set Username to your token and Password to x." },
      { name: "Test and save", text: "Tap Test to verify connectivity, then tap Save and set as active node." },
    ],
  },
  {
    id: "wallet-cli",
    route: "/docs/wallets/cli/",
    sourceFile: "content/wallets/cli.md",
    title: "Connect monero-wallet-cli & monero-wallet-rpc to mnr",
    navTitle: "CLI & RPC",
    badge: "Wallet Guide",
    category: "Wallets",
    description:
      "Command line flags, CA certificate bundles across Linux, macOS, and Windows, monero-wallet-rpc configuration, and Tor/I2P proxying.",
    hiddenFromTabs: true,
    featured: true,
    keywords: ["cli", "monero-wallet-cli", "monero-wallet-rpc", "rpc", "daemon-login", "daemon-ssl", "ca-certificates", "tor", "i2p", "curl", "headless"],
    howToSteps: [
      { name: "Obtain an mnr token", text: "Generate a token on mnr.network/get-token/." },
      { name: "Locate CA bundle", text: "Identify your operating system certificate bundle path (/etc/ssl/certs/ca-certificates.crt on Debian/Ubuntu, or brew on macOS)." },
      { name: "Run CLI with flags", text: "Execute monero-wallet-cli with --daemon-address rpc.mnr.network:443 --daemon-login <token>:x --daemon-ssl enabled --daemon-ssl-ca-certificates <path>." },
      { name: "Verify headers", text: "Verify connection metadata using curl -si https://rpc.mnr.network/v1/<token>/get_height." },
    ],
  },
  {
    id: "wallet-ripley",
    route: "/docs/wallets/ripley/",
    sourceFile: "content/wallets/ripley.md",
    title: "Connect Ripley Terminal (RipleyOS) to mnr",
    navTitle: "Ripley Terminal",
    badge: "Wallet Guide",
    category: "Wallets",
    description:
      "Step-by-step guide for Ripley Terminal / RipleyOS: client-side view key scanning, Clearnet path-token manual uplink, and monero-oxide compatibility.",
    hiddenFromTabs: true,
    featured: true,
    keywords: ["ripley", "ripley terminal", "ripleyos", "terminal", "light wallet", "view key", "manual uplink", "clearnet", "customnodeaddress", "monero-oxide"],
    howToSteps: [
      { name: "Obtain an mnr token", text: "Generate an access token on mnr.network/get-token/." },
      { name: "Open Uplink settings", text: "In Ripley Terminal, navigate to Settings → Uplink_Protocols." },
      { name: "Select Clearnet routing", text: "Set Uplink_Routing to Clearnet." },
      { name: "Enter Manual Uplink Address", text: "Paste https://rpc.mnr.network/v1/<token> into Manual_Uplink_Address without trailing /json_rpc." },
      { name: "Save and sync", text: "Save the settings to initiate fast block sync via bulk get_blocks.bin." },
    ],
  },
  {
    id: "tokens",
    route: "/docs/tokens/",
    sourceFile: "content/tokens-and-billing.md",
    title: "Monero RPC Tokens & Pricing: Free Tier & XMR Invoices",
    navTitle: "Tokens & billing",
    badge: "Guide",
    description:
      "Free and Pro tiers, work units, instant anonymous token generation, paying Pro invoices in XMR, renewing, and rotating.",
    keywords: ["tokens", "billing", "free tier", "pro tier", "work units", "wu", "xmr invoice", "renew", "rotate"],
    ogImage: "https://mnr.network/og-token.png",
  },
  {
    id: "method-policy",
    route: "/docs/method-policy/",
    sourceFile: "content/method-policy.md",
    title: "Monero RPC Method Policy & Verification Rules",
    navTitle: "Method Policy",
    badge: "Generated",
    description:
      "Verification rules, cache bounds, upstream quorum requirements and timeouts for every Monero daemon JSON-RPC and legacy method, generated from source code.",
    keywords: ["method policy", "rpc", "json-rpc", "verification", "cache", "swr", "quorum", "get_block", "get_outs", "send_raw_transaction"],
  },
  {
    id: "roadmap",
    route: "/docs/roadmap/",
    sourceFile: "content/roadmap.md",
    title: "mnr Protocol Roadmap: Stages 0 to 2 — Monero RPC Mesh",
    navTitle: "Roadmap",
    badge: "Stages 0–2",
    description:
      "The three stages of mnr: live verified proxy (Stage 0), owned mesh with SLA (Stage 1), and permissionless operator network (Stage 2).",
    keywords: ["roadmap", "stage 0", "stage 1", "stage 2", "mesh", "operator network", "payouts"],
  },
  {
    id: "stage0-mvp",
    route: "/docs/stage0-mvp/",
    sourceFile: "content/stage0-mvp-plan.md",
    title: "Stage 0 Plan: Verified Monero RPC Proxy Over Public Nodes",
    navTitle: "Stage 0 plan",
    badge: "Plan",
    description:
      "Engineering notes for the Stage 0 verified proxy: rules toward public nodes, upstream pool and quorum tip, verification, method policy, and limits.",
    plan: {
      upstream: "../mnr/docs/stage0-mvp-plan.md",
      keepSections: [1, 2, 3, 4, 5, 6, 8],
      lead:
        "The engineering notes behind Stage 0, the verified proxy that is live today. Rendered from the [plan in the code repository](https://github.com/mnrnetwork/mnr/blob/main/docs/stage0-mvp-plan.md) with the build schedule and internal decisions left out. For the short version, read [How mnr works](/docs/how-it-works/).",
      dropLineIf: [/Ripley|KYC\.RIP/],
      replace: [
        [/Seed list curated by B from/g, "Seed list curated from"],
        [/but B emails or messages every operator/g, "but we contact every operator"],
        [/, and the gate to each is in §9\./g, "."],
        [/\$9 is deliberately a supporter price\. It pays the two boxes at ~15 subscribers, and it tests the only question Stage 0 needs to answer: \*(.*?)\*/g, "$9 is deliberately a supporter price. It tests one question: *$1*"],
      ],
    },
  },
  {
    id: "stage1-gateway",
    route: "/docs/stage1-gateway/",
    sourceFile: "content/stage1-gateway-development-plan.md",
    title: "Stage 1 Plan: Monero RPC Gateway Architecture & Mesh",
    navTitle: "Stage 1 plan",
    badge: "Plan",
    description:
      "Engineering notes for the Stage 1 gateway: owned monerod nodes on independent providers, edge authentication with path tokens and Basic auth, and XMR billing.",
    plan: {
      upstream: "../mnr/docs/stage1-gateway-development-plan.md",
      keepSections: [1, 2, 3, 4, 5, 8],
      lead:
        "The engineering notes behind Stage 1, the owned mesh with an SLA. Rendered from the [plan in the code repository](https://github.com/mnrnetwork/mnr/blob/main/docs/stage1-gateway-development-plan.md) with milestones, cost model and internal decisions left out. See the [roadmap](/docs/roadmap/) for where this sits.",
      dropLineIf: [/Ripley|KYC\.RIP|dogfood/i],
      vendorReplace: [
        // Retired logging claim: name what it replaced without repeating the phrase.
        [/\| "Zero-log" replaced by a defined logging policy \|/g, '| Defined logging policy replacing the earlier logging-free claim |'],
        [/### 3\.6 Logging policy \(replaces "zero-log"\)/g, "### 3.6 Logging policy (replaces the earlier logging-free claim)"],
        [/\*\*"No application-level request logging, no accounts, no KYC\."\*\* Not "zero-log", not "zero-knowledge"\./g, '**"No application-level request logging, no accounts, no KYC."** Do not describe the service as "logging-free" or "zero-knowledge".'],
      ],
    },
  },
  {
    id: "stage2-network",
    route: "/docs/stage2-network/",
    sourceFile: "content/stage2-network-protocol-architecture.md",
    title: "Stage 2 Plan: mnr Network Protocol & Operator Settlement",
    navTitle: "Stage 2 protocol",
    badge: "Protocol",
    description:
      "Protocol notes for Stage 2: permissionless operator network, roles, session auth, verification rules, cryptographic fault log, and weekly XMR settlement.",
    plan: {
      upstream: "../mnr/docs/stage2-network-protocol-architecture.md",
      keepSections: [1, 2, 3, 4],
      lead:
        "The protocol and component design behind Stage 2, the permissionless operator network. Rendered from the [architecture document in the code repository](https://github.com/mnrnetwork/mnr/blob/main/docs/stage2-network-protocol-architecture.md) with the build plan and internal decisions left out. See the [roadmap](/docs/roadmap/) for the principles in brief.",
      dropLineIf: [/Ripley|KYC\.RIP/],
    },
  },
  {
    id: "learn-hub",
    route: "/learn/",
    sourceFile: "content/learn/index.md",
    title: "Monero RPC Concepts, Explainers & Architecture",
    navTitle: "Learn",
    badge: "Explainers",
    category: "Learn",
    hiddenFromTabs: true,
    description:
      "Deep-dive conceptual explainers on Monero daemon RPC, public node risks, multi-node quorum verification, and trust-minimized architecture.",
    keywords: ["learn", "explainers", "verified monero rpc", "trusted daemon", "monero.fail", "quorum"],
    featured: true,
  },
  {
    id: "what-is-verified-monero-rpc",
    route: "/learn/what-is-verified-monero-rpc/",
    sourceFile: "content/learn/what-is-verified-monero-rpc.md",
    title: "What Is a Verified Monero RPC? Why One Public Node Is Not Enough",
    navTitle: "Verified Monero RPC",
    badge: "Explainer",
    category: "Learn",
    hiddenFromTabs: true,
    description:
      "A verified Monero RPC recomputes block and tx hashes and checks multi-node consensus before answering, unlike relying on a single public daemon.",
    keywords: ["verified monero rpc", "public node risks", "quorum", "block hash verification", "mnr-relay"],
    featured: true,
  },
  {
    id: "never-tick-trusted-third-party-node",
    route: "/learn/never-tick-trusted-third-party-node/",
    sourceFile: "content/learn/never-tick-trusted-third-party-node.md",
    title: "Never Tick Trusted on a Third-Party Monero Node—What the Flag Actually Does",
    navTitle: "Never Tick Trusted",
    badge: "Explainer",
    category: "Learn",
    hiddenFromTabs: true,
    description:
      "The Trusted daemon checkbox is for nodes you control. On a public remote node it weakens wallet checks—here is what it means and what mnr verifies instead.",
    keywords: ["trusted daemon", "--trusted-daemon", "untrusted daemon", "remote node privacy", "decoy", "get_outs"],
    featured: true,
  },
  {
    id: "safer-than-random-monero-fail-node",
    route: "/learn/safer-than-random-monero-fail-node/",
    sourceFile: "content/learn/safer-than-random-monero-fail-node.md",
    title: "Safer Than Picking a Random monero.fail Node: One Address, Multi-Node Checks",
    navTitle: "monero.fail vs mnr",
    badge: "Explainer",
    category: "Learn",
    hiddenFromTabs: true,
    description:
      "monero.fail lists nodes; it does not check answers. mnr.network is one daemon address with hash checks and multi-node quorum before your wallet gets a reply.",
    keywords: ["monero.fail", "node roulette", "public remote node", "verified monero rpc", "quorum"],
    featured: true,
  },
  {
    id: "own-node-vs-verified-proxy",
    route: "/learn/own-node-vs-verified-proxy/",
    sourceFile: "content/learn/own-node-vs-verified-proxy.md",
    title: "Own Monero Node vs Verified RPC Proxy: The Honest Middle Option",
    navTitle: "Own Node vs Verified Proxy",
    badge: "Comparison",
    category: "Learn",
    hiddenFromTabs: true,
    description:
      "Own node is best for privacy. A random public node is easiest. mnr sits in between: one address, hash + quorum checks, no SLA theater.",
    keywords: ["monero own node", "remote node", "verified monero rpc", "pruned node", "bootstrap daemon", "mnr free vs pro", "remote node privacy"],
    featured: true,
  },
  {
    id: "failover-proxy-vs-hash-quorum",
    route: "/learn/failover-proxy-vs-hash-quorum/",
    sourceFile: "content/learn/failover-proxy-vs-hash-quorum.md",
    title: "Failover Is Not Verification: monerod-proxy / HAProxy vs Hash + Quorum",
    navTitle: "Failover vs Verification",
    badge: "Architecture",
    category: "Learn",
    hiddenFromTabs: true,
    description:
      "monerod-proxy and HAProxy keep you online when a node dies. They do not recompute block hashes or require multi-node agreement. mnr does.",
    keywords: ["monerod-proxy", "haproxy monero", "rpc failover", "quorum verification", "hash check", "load balance"],
    featured: true,
  },
  {
    id: "remote-daemon-vs-mymonero-lws",
    route: "/learn/remote-daemon-vs-mymonero-lws/",
    sourceFile: "content/learn/remote-daemon-vs-mymonero-lws.md",
    title: "Remote Monero Daemon vs MyMonero / LWS: Keys Local vs Sharing a View Key",
    navTitle: "Remote Daemon vs LWS",
    badge: "Deep Dive",
    category: "Learn",
    hiddenFromTabs: true,
    description:
      "A normal remote daemon never gets your view key. LWS/MyMonero-style servers scan with it. Know which model you are using—and where mnr fits.",
    keywords: ["mymonero vs remote node", "monero lws", "daemon rpc", "view key", "light wallet server", "client-side scanning"],
    featured: true,
  },
  {
    id: "read-upstreams-verified-transparency-log",
    route: "/learn/read-upstreams-verified-transparency-log/",
    sourceFile: "content/learn/read-upstreams-verified-transparency-log.md",
    title: "How to Read mnr /upstreams and the /verified Transparency Log",
    navTitle: "Reading Transparency Logs",
    badge: "Field Guide",
    category: "Learn",
    hiddenFromTabs: true,
    description:
      "Do not trust marketing—read live upstreams, verified counts, faults, and weekly logs. Here is what each column means.",
    keywords: ["mnr upstreams", "monero rpc transparency log", "verification log", "quorum tip", "fault ejection", "mnr-optout"],
    featured: true,
  },
  {
    id: "connect-mnr-over-tor-i2p",
    route: "/learn/connect-mnr-over-tor-i2p/",
    sourceFile: "content/learn/connect-mnr-over-tor-i2p.md",
    title: "Connect to mnr over Tor or I2P (Onion and b32 Endpoints)",
    navTitle: "Connect over Tor / I2P",
    badge: "How-To",
    category: "Learn",
    hiddenFromTabs: true,
    description:
      "Clearnet mnr still sees your IP. Use the published onion or I2P endpoints with a SOCKS proxy—step-by-step for major wallets.",
    keywords: ["monero tor remote node", "connect monero wallet tor onion", "i2p monero node", "mnr onion", "socks5 proxy", "feather tor", "cake orbot"],
    featured: true,
  },
  {
    id: "monero-wallet-rpc-agent-verified-rpc",
    route: "/learn/monero-wallet-rpc-agent-verified-rpc/",
    sourceFile: "content/learn/monero-wallet-rpc-agent-verified-rpc.md",
    title: "Point monero-wallet-rpc or an Agent at a Verified Monero RPC",
    navTitle: "wallet-rpc & Agent Guide",
    badge: "Builders",
    category: "Learn",
    hiddenFromTabs: true,
    description:
      "Wire monero-wallet-rpc to rpc.mnr.network with daemon-login token, SSL, and Trusted off—plus notes for autonomous agents.",
    keywords: ["monero-wallet-rpc remote daemon", "daemon-login", "verified monero rpc", "agent monero rpc", "mnr-verify header", "untrusted-daemon"],
    featured: true,
  },
  {
    id: "mnr-vs-seth-hashvault-cake-onion",
    route: "/learn/mnr-vs-seth-hashvault-cake-onion/",
    sourceFile: "content/learn/mnr-vs-seth-hashvault-cake-onion.md",
    title: "mnr vs Seth for Privacy, HashVault, or Cake Onion Alone",
    navTitle: "mnr vs Single Operators",
    badge: "Comparison",
    category: "Learn",
    hiddenFromTabs: true,
    description:
      "Seth, HashVault, and Cake onion are real community nodes. mnr can use them as upstreams—and still hash-check and quorum-check before you see an answer.",
    keywords: ["seth for privacy node", "cake wallet onion node", "hashvault monero node", "single public node", "multi-node quorum", "mnr upstreams"],
    featured: true,
  },
  {
    id: "read-monero-mempool-restricted-rpc",
    route: "/learn/read-monero-mempool-restricted-rpc/",
    sourceFile: "content/learn/read-monero-mempool-restricted-rpc.md",
    title: "Read the Monero Mempool After /get_transaction_pool Went Away",
    navTitle: "Mempool on Restricted RPC",
    badge: "Builders",
    category: "Learn",
    hiddenFromTabs: true,
    description:
      "monerod 0.18.5.3 refuses /get_transaction_pool on restricted nodes. Build a live mempool feed from pool hashes plus verified get_transactions, or use mnr's composed listing.",
    keywords: ["get_transaction_pool restricted", "get_transaction_pool_hashes", "monero mempool api", "monero block explorer rpc", "monerod 0.18.5.3", "verified mempool"],
    featured: true,
  },
];

// The method policy is generated from mnr-core; when the code repo is
// checked out next to this one, refresh the vendored copy at build time so
// the page can never drift from the code.
const METHOD_POLICY_SOURCE = "../mnr/docs/method-policy.md";

function renderNavTabs(currentId: string): string {
  const visibleDocs = DOCS.filter((d) => !d.hiddenFromTabs);
  return `
    <nav class="docs-tabs" aria-label="Documentation sections">
      ${visibleDocs.map((d) => {
        const isActive = d.id === currentId || (d.id === "connect-wallets" && currentId.startsWith("wallet-"));
        return `<a href="${d.route}" class="doc-tab ${isActive ? "active" : ""}">
          <span>${d.navTitle}</span>
          ${d.badge ? `<span class="tab-badge">${d.badge}</span>` : ""}
        </a>`;
      }).join("\n      ")}
    </nav>
  `;
}

function renderHtmlLayout(doc: DocMeta, contentHtml: string): string {
  const canonicalUrl = `https://mnr.network${doc.route}`;

  const isLearn = doc.category === "Learn" || doc.route.startsWith("/learn/");
  const isVerified = doc.category === "Verified" || doc.route.startsWith("/verified/");

  const breadcrumbItems: any[] = [
    {
      "@type": "ListItem",
      position: 1,
      name: "mnr",
      item: "https://mnr.network/",
    },
  ];

  if (isLearn) {
    breadcrumbItems.push({
      "@type": "ListItem",
      position: 2,
      name: "learn",
      item: "https://mnr.network/learn/",
    });
    if (doc.id !== "learn-hub" && doc.id !== "learn") {
      breadcrumbItems.push({
        "@type": "ListItem",
        position: 3,
        name: doc.navTitle,
        item: canonicalUrl,
      });
    }
  } else if (isVerified) {
    breadcrumbItems.push({
      "@type": "ListItem",
      position: 2,
      name: "verified",
      item: "https://mnr.network/verified/",
    });
    if (doc.id !== "verified") {
      breadcrumbItems.push({
        "@type": "ListItem",
        position: 3,
        name: doc.navTitle,
        item: canonicalUrl,
      });
    }
  } else {
    breadcrumbItems.push({
      "@type": "ListItem",
      position: 2,
      name: "docs",
      item: "https://mnr.network/docs/",
    });
    if (doc.category === "Wallets" || doc.id.startsWith("wallet-")) {
      breadcrumbItems.push(
        {
          "@type": "ListItem",
          position: 3,
          name: "Wallets",
          item: "https://mnr.network/docs/connect-wallets/",
        },
        {
          "@type": "ListItem",
          position: 4,
          name: doc.navTitle,
          item: canonicalUrl,
        }
      );
    } else if (doc.id !== "hub") {
      breadcrumbItems.push({
        "@type": "ListItem",
        position: 3,
        name: doc.navTitle,
        item: canonicalUrl,
      });
    }
  }

  const graph: any[] = [
    {
      "@type": "WebPage",
      "@id": `${canonicalUrl}#webpage`,
      url: canonicalUrl,
      name: doc.title,
      description: doc.description,
      isPartOf: {
        "@type": "WebSite",
        "@id": "https://mnr.network/#website",
        "url": "https://mnr.network/",
        "name": "mnr (Monero Network Relay)",
        "alternateName": [
          "mnr",
          "mnr network",
          "mnr.network",
          "Monero Network Relay",
          "Monero Node Relay"
        ],
        "disambiguatingDescription": "Cryptographic Monero RPC proxy and decentralized consensus relay network for Monero (XMR) wallets; distinct from MTA Metro-North Railroad, Ontario Ministry of Natural Resources, and unrelated npm package 'mnr'.",
      },
    },
    {
      "@type": "BreadcrumbList",
      "@id": `${canonicalUrl}#breadcrumbs`,
      itemListElement: breadcrumbItems,
    },
  ];

  if (doc.howToSteps && doc.howToSteps.length > 0) {
    graph.push({
      "@type": "HowTo",
      "@id": `${canonicalUrl}#howto`,
      name: doc.title,
      description: doc.description,
      step: doc.howToSteps.map((step, idx) => ({
        "@type": "HowToStep",
        position: idx + 1,
        name: step.name,
        text: step.text,
        url: `${canonicalUrl}#step-${idx + 1}`,
      })),
    });
  } else if (doc.id !== "hub") {
    graph.push({
      "@type": "TechArticle",
      "@id": `${canonicalUrl}#article`,
      headline: doc.title,
      description: doc.description,
      url: canonicalUrl,
      inLanguage: "en",
      proficiencyLevel: "Expert",
      citation: [
        {
          "@type": "WebSite",
          "name": "monero.fail",
          "url": "https://monero.fail"
        },
        {
          "@type": "WebSite",
          "name": "Seth For Privacy",
          "url": "https://sethforprivacy.com"
        },
        {
          "@type": "WebSite",
          "name": "Cake Wallet",
          "url": "https://cakewallet.com"
        }
      ],
      author: {
        "@type": "Organization",
        "name": "mnr (Monero Network Relay)",
        "url": "https://mnr.network/",
        "sameAs": [
          "https://github.com/mnrnetwork/mnr",
          "https://crates.io/crates/mnr",
          "https://pypi.org/project/mnr/",
          "https://www.npmjs.com/package/mnr-network"
        ]
      },
      publisher: {
        "@type": "Organization",
        "name": "mnr (Monero Network Relay)",
        "url": "https://mnr.network/",
        "logo": {
          "@type": "ImageObject",
          "url": "https://mnr.network/favicon-192.png",
        },
        "sameAs": [
          "https://github.com/mnrnetwork/mnr",
          "https://crates.io/crates/mnr",
          "https://pypi.org/project/mnr/",
          "https://www.npmjs.com/package/mnr-network"
        ]
      },
    });
  }

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": graph,
  };

  const ogImageUrl = doc.ogImage || (isLearn ? "https://mnr.network/og-learn.png" : "https://mnr.network/og-docs.png");

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${doc.title} — mnr (Monero Network Relay)</title>
  <meta name="description" content="${doc.description}">
  <link rel="canonical" href="${canonicalUrl}">
  <meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1">
  <meta property="og:title" content="${doc.title} — mnr (Monero Network Relay)">
  <meta property="og:description" content="${doc.description}">
  <meta property="og:type" content="article">
  <meta property="og:url" content="${canonicalUrl}">
  <meta property="og:site_name" content="mnr (Monero Network Relay)">
  <meta property="og:image" content="${ogImageUrl}">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${doc.title} — mnr (Monero Network Relay)">
  <meta name="twitter:description" content="${doc.description}">
  <meta name="twitter:image" content="${ogImageUrl}">
  <link rel="icon" href="/favicon.svg" type="image/svg+xml">
  <link rel="icon" href="/favicon-32.png" sizes="32x32" type="image/png">
  <link rel="icon" href="/favicon-16.png" sizes="16x16" type="image/png">
  <link rel="apple-touch-icon" href="/apple-touch-icon.png">
  <link rel="manifest" href="/site.webmanifest">
  <link rel="alternate" type="text/markdown" href="${doc.route}index.md">
  <link rel="alternate" type="text/markdown" title="LLM context" href="/llms.txt">
  <link rel="api-catalog" type="application/linkset+json" href="/.well-known/api-catalog">
  <link rel="service-desc" type="application/vnd.oai.openapi+json" href="/openapi.json">
  <link rel="service-doc" type="text/html" href="/docs/method-policy/">
  <link rel="describedby" type="text/markdown" href="/llms.txt">
  <link rel="stylesheet" href="/search.css">
  <script src="/webmcp.js"></script>
  <script type="application/ld+json">
  ${JSON.stringify(jsonLd, null, 2)}
  </script>
  <script>
    try { var t = localStorage.getItem('mnr-theme'); if (t === 'light' || t === 'dark') document.documentElement.setAttribute('data-theme', t); } catch (e) {}
  </script>
  <style>
    @font-face {
      font-family: "Geist";
      font-style: normal;
      font-weight: 100 900;
      font-display: swap;
      src: url("/fonts/geist-latin.woff2") format("woff2");
      unicode-range: U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD;
    }
    @font-face {
      font-family: "Geist Mono";
      font-style: normal;
      font-weight: 100 900;
      font-display: swap;
      src: url("/fonts/geist-mono-latin.woff2") format("woff2");
      unicode-range: U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD;
    }
    :root {
      --accent: #F26822;
      --bg: #FBFAF8; --bg-alt: #F3EFEA; --fg: #1B1917; --fg-2: #4A4541; --muted: #6B655F; --card: #FFFFFF;
      --line: #E8E3DD; --line-strong: #DDD8D2; --log-bg: #1B1917; --log-fg: #E9E4DE;
      --inverse-bg: #1B1917; --inverse-fg: #E9E4DE; --inverse-strong: #FFFFFF; --inverse-muted: #B8B1A9; --inverse-line: #3A3531;
      --pill-bg: #FFF4E5;
      --link: #000000;
      --link-hover: #C2410C;
      color-scheme: light;
    }
    @media (prefers-color-scheme: dark) {
      :root:not([data-theme="light"]) {
        --bg: #141210; --bg-alt: #1B1917; --fg: #ECE7E1; --fg-2: #C9C2BA; --muted: #9A938B; --card: #1E1B18;
        --line: #2E2A26; --line-strong: #3A3531; --log-bg: #0E0D0C; --log-fg: #E9E4DE;
        --inverse-bg: #221F1B; --inverse-fg: #E9E4DE; --inverse-strong: #FFFFFF; --inverse-muted: #B8B1A9; --inverse-line: #3F3A35;
        --pill-bg: #3A2A14;
        --link: #FFFFFF;
        --link-hover: #F26822;
        color-scheme: dark;
      }
    }
    :root[data-theme="dark"] {
      --bg: #141210; --bg-alt: #1B1917; --fg: #ECE7E1; --fg-2: #C9C2BA; --muted: #9A938B; --card: #1E1B18;
      --line: #2E2A26; --line-strong: #3A3531; --log-bg: #0E0D0C; --log-fg: #E9E4DE;
      --inverse-bg: #221F1B; --inverse-fg: #E9E4DE; --inverse-strong: #FFFFFF; --inverse-muted: #B8B1A9; --inverse-line: #3F3A35;
      --pill-bg: #3A2A14;
      --link: #FFFFFF;
      --link-hover: #F26822;
      color-scheme: dark;
    }

    * { box-sizing: border-box; }
    html { scroll-behavior: smooth; }
    body { margin: 0; background: var(--bg); color: var(--fg); font-family: "Geist", "Helvetica Neue", Helvetica, Arial, sans-serif; font-size: 16.5px; line-height: 1.65; -webkit-font-smoothing: antialiased; }
    a { color: var(--fg); text-decoration: none; } a:hover { color: var(--link-hover); }
    p { margin: 0 0 16px; }
    .mono { font-family: "Geist Mono", ui-monospace, "SF Mono", Menlo, Consolas, monospace; }
    .wrap { max-width: 1120px; margin: 0 auto; padding: 0 32px; }
    .doc-wrap { max-width: 920px; margin: 0 auto; padding: 48px 32px 96px; }
    .rule { height: 1px; background: var(--line); }
    
    .navlinks { display: flex; gap: 28px; align-items: center; font-size: 15px; font-weight: 500; }
    .btn { display: inline-flex; align-items: center; justify-content: center; height: 44px; padding: 0 20px; border-radius: 10px; font-weight: 600; font-size: 15px; white-space: nowrap; }
    .btn-primary { background: var(--accent); color: #FFFFFF; } .btn-primary:hover { background: #C2410C; color: #FFFFFF; }
    .btn-sm { height: 40px; padding: 0 16px; font-size: 14px; }
    .theme-btn { display: inline-flex; align-items: center; justify-content: center; width: 40px; height: 40px; border-radius: 10px; border: 1px solid var(--line-strong); background: var(--card); color: var(--fg); cursor: pointer; padding: 0; }
    .theme-btn .sun { display: none; } .theme-btn .moon { display: block; }
    :root[data-theme="dark"] .theme-btn .sun { display: block; } :root[data-theme="dark"] .theme-btn .moon { display: none; }
    @media (prefers-color-scheme: dark) {
      :root:not([data-theme="light"]) .theme-btn .sun { display: block; }
      :root:not([data-theme="light"]) .theme-btn .moon { display: none; }
    }
    .mark { display: block; flex: none; color: var(--fg); }

    /* Docs Navigation & Tabs */
    .docs-tabs-bar { background: var(--bg-alt); border-bottom: 1px solid var(--line); padding: 10px 0; position: sticky; top: 0; z-index: 10; backdrop-filter: blur(12px); }
    .docs-tabs { display: flex; gap: 8px; overflow-x: auto; padding: 4px 0; -webkit-overflow-scrolling: touch; }
    .doc-tab { display: inline-flex; align-items: center; gap: 6px; padding: 8px 14px; border-radius: 8px; font-size: 14px; font-weight: 500; color: var(--fg-2); border: 1px solid transparent; white-space: nowrap; transition: all 0.15s ease; }
    .doc-tab:hover { background: var(--card); border-color: var(--line); color: var(--fg); }
    .doc-tab.active { background: var(--card); border-color: var(--line-strong); color: var(--fg); font-weight: 600; }
    .tab-badge { font-size: 11px; padding: 2px 6px; border-radius: 999px; background: var(--pill-bg); border: 1px solid var(--line); color: var(--accent); font-family: "Geist Mono", monospace; }

    /* Breadcrumbs */
    .breadcrumbs { display: flex; align-items: center; gap: 8px; font-size: 13.5px; color: var(--muted); margin-bottom: 24px; font-family: "Geist Mono", monospace; }
    .breadcrumbs a { color: var(--muted); } .breadcrumbs a:hover { color: var(--accent); }
    .breadcrumbs span { color: var(--fg); }

    /* Prose Styling */
    .prose { color: var(--fg); line-height: 1.7; }
    .prose p, .prose li, .prose blockquote { overflow-wrap: break-word; }
    .prose a {
      color: var(--link);
      font-weight: 600;
      text-decoration: none;
      transition: color 0.15s ease, text-decoration 0.15s ease;
    }
    .prose a:hover {
      color: var(--link-hover);
      text-decoration: underline;
      text-underline-offset: 3.5px;
      text-decoration-thickness: 1.5px;
    }
    .prose a code:not(pre code) {
      font-weight: 600;
      color: var(--link);
      border-color: var(--line-strong);
      display: inline-block;
      text-decoration: none;
      transition: color 0.15s ease, border-color 0.15s ease;
    }
    .prose a:hover code:not(pre code) {
      color: var(--link-hover);
      border-color: var(--link-hover);
    }
    .prose h1 { font-size: 38px; line-height: 1.15; letter-spacing: -0.02em; font-weight: 700; margin: 0 0 20px; }
    .prose h2 { font-size: 26px; line-height: 1.25; letter-spacing: -0.015em; font-weight: 600; margin: 48px 0 16px; padding-bottom: 8px; border-bottom: 1px solid var(--line); }
    .prose h3 { font-size: 20px; line-height: 1.35; font-weight: 600; margin: 32px 0 12px; }
    .prose h4 { font-size: 17px; font-weight: 600; margin: 24px 0 8px; }
    .prose ul, .prose ol { margin: 0 0 20px; padding-left: 24px; }
    .prose li { margin-bottom: 8px; }
    .prose hr { border: 0; height: 1px; background: var(--line); margin: 40px 0; }
    .prose blockquote { margin: 24px 0; padding: 12px 20px; border-left: 3px solid var(--accent); background: var(--bg-alt); border-radius: 0 8px 8px 0; color: var(--fg-2); }
    .prose blockquote p:last-child { margin-bottom: 0; }

    .prose code:not(pre code) {
      font-family: "Geist Mono", monospace;
      font-size: 13.5px;
      background: var(--bg-alt);
      border: 1px solid var(--line);
      border-radius: 5px;
      padding: 2px 6px;
      color: var(--fg);
    }
    .prose pre {
      background: var(--log-bg);
      color: var(--log-fg);
      border-radius: 12px;
      padding: 18px 20px;
      font-size: 13.5px;
      line-height: 1.6;
      overflow-x: auto;
      margin: 24px 0;
      border: 1px solid var(--line);
      font-family: "Geist Mono", monospace;
    }
    .prose pre code { background: transparent; padding: 0; border: 0; color: inherit; }

    /* Tables */
    .prose .table-wrap {
      overflow-x: auto;
      margin: 28px 0;
      border: 1px solid var(--line);
      border-radius: 12px;
      background: var(--card);
      -webkit-overflow-scrolling: touch;
      box-shadow: 0 1px 3px rgba(0, 0, 0, 0.02);
    }
    .prose table.doc-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 14px;
      line-height: 1.55;
      margin: 0;
      text-align: left;
    }
    .prose table.table-wide {
      min-width: 900px;
    }
    .prose table.table-ultra-wide {
      min-width: 1240px;
    }
    .prose th,
    .prose td {
      padding: 12px 16px;
      border-bottom: 1px solid var(--line);
      vertical-align: top;
      word-break: normal;
      overflow-wrap: normal;
    }
    .prose th {
      font-weight: 600;
      font-size: 12px;
      letter-spacing: 0.05em;
      text-transform: uppercase;
      color: var(--muted);
      background: var(--bg-alt);
      border-bottom: 1px solid var(--line-strong);
      white-space: nowrap;
      vertical-align: bottom;
    }
    .prose td code {
      white-space: nowrap;
      font-size: 13px;
    }
    .prose tbody tr:last-child td { border-bottom: 0; }
    .prose tbody tr:hover td { background: var(--bg-alt); }

    /* Specific column rules for method policy table */
    .prose table.table-ultra-wide th:nth-child(1),
    .prose table.table-ultra-wide td:nth-child(1) {
      white-space: nowrap;
      min-width: 190px;
    }
    .prose table.table-ultra-wide th:nth-child(2),
    .prose table.table-ultra-wide td:nth-child(2) {
      white-space: nowrap;
      min-width: 90px;
    }
    .prose table.table-ultra-wide th:nth-child(3),
    .prose table.table-ultra-wide td:nth-child(3) {
      white-space: nowrap;
      min-width: 95px;
    }
    .prose table.table-ultra-wide th:nth-child(4),
    .prose table.table-ultra-wide td:nth-child(4) {
      min-width: 250px;
    }
    .prose table.table-ultra-wide th:nth-child(5),
    .prose table.table-ultra-wide td:nth-child(5) {
      min-width: 240px;
    }
    .prose table.table-ultra-wide th:nth-child(6),
    .prose table.table-ultra-wide td:nth-child(6) {
      white-space: nowrap;
      min-width: 120px;
    }
    .prose table.table-ultra-wide th:nth-child(7),
    .prose table.table-ultra-wide td:nth-child(7) {
      white-space: nowrap;
      min-width: 95px;
      text-align: right;
    }
    .prose table.table-ultra-wide th:nth-child(8),
    .prose table.table-ultra-wide td:nth-child(8) {
      min-width: 240px;
    }

    /* Hub Cards */
    .hub-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 20px; margin: 32px 0 48px; }
    .hub-card { background: var(--card); border: 1px solid var(--line); border-radius: 14px; padding: 24px; transition: border-color 0.15s ease, transform 0.15s ease; display: flex; flex-direction: column; gap: 10px; }
    .hub-card:hover { border-color: var(--accent); transform: translateY(-2px); }
    .hub-card h3 { font-size: 18px; font-weight: 600; margin: 0; color: var(--fg); }
    .hub-card p { font-size: 14.5px; color: var(--muted); margin: 0; line-height: 1.5; }
    .prose a.hub-card, .prose a.hub-card:hover { color: inherit; font-weight: inherit; text-decoration: none; }
    .prose a.hub-card:hover .hub-card-meta span { text-decoration: underline; text-underline-offset: 3.5px; }
    .hub-card-meta { display: flex; align-items: center; justify-content: space-between; margin-top: auto; padding-top: 12px; font-size: 13px; font-family: "Geist Mono", monospace; color: var(--accent); }

    @media (max-width: 768px) {
      .wrap, .doc-wrap { padding: 0 20px; }
      .navlinks { display: none; }
      .hub-grid { grid-template-columns: 1fr; }
      .prose h1 { font-size: 30px; }
      .prose h2 { font-size: 22px; }
    }
      .brand-text { display: flex; flex-direction: column; line-height: 1; gap: 4px; }
    .brand-tag { display: none; font-size: 10px; font-weight: 600; letter-spacing: 0.09em; text-transform: uppercase; color: var(--muted); white-space: nowrap; }
    @media (min-width: 900px) { .brand-tag { display: block; } }
  </style>
</head>
<body>

  <!-- Header -->
  <header class="wrap" style="display: flex; align-items: center; justify-content: space-between; height: 72px;">
    <a href="/" style="display: flex; align-items: center; gap: 10px; font-weight: 700; font-size: 22px; letter-spacing: -0.02em;" aria-label="mnr, Monero Network Relay: home" title="mnr — Monero Network Relay">
      <svg class="mark" width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"><circle cx="16.5" cy="12" r="5.2" fill="var(--accent)"/><path d="M5.2 6.6 L11.9 10.1 M5.2 17.4 L11.9 13.9" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/><circle cx="5.2" cy="6.6" r="2.1" fill="currentColor"/><circle cx="5.2" cy="17.4" r="2.1" fill="currentColor"/></svg>
      <span class="brand-text"><span>mnr</span><span class="brand-tag">Monero Network Relay</span></span>
    </a>
    <nav class="navlinks" aria-label="Sections">
      <a href="/docs/how-it-works/">How it works</a>
      <a href="/upstreams/">Upstreams</a>
      <a href="/get-token/">Pricing</a>
      <a href="/docs/" style="color: var(--accent); font-weight: 600;">Docs</a>
      <a href="https://github.com/mnrnetwork/mnr" target="_blank" rel="noopener noreferrer" class="mono" style="font-weight: 500;">GitHub</a>
    </nav>
    <div style="display: flex; align-items: center; gap: 10px;">
      <button class="search-trigger" id="docsearch-trigger" type="button" aria-label="Search documentation" title="Search (⌘K or /)">
        <svg class="search-icon" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line></svg>
        <span class="search-trigger-text">Search docs...</span>
        <kbd class="search-kbd">⌘K</kbd>
      </button>
      <button class="theme-btn" id="theme-toggle" type="button" title="Switch light / dark" aria-label="Switch light / dark">
        <svg class="sun" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"></circle><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"></path></svg>
        <svg class="moon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"></path></svg>
      </button>
      <a href="/get-token/" class="btn btn-primary btn-sm">Get a free token</a>
    </div>
  </header>
  <div class="rule"></div>

  <!-- Docs Sub-Nav Tabs -->
  <div class="docs-tabs-bar">
    <div class="wrap">
      ${renderNavTabs(doc.id)}
    </div>
  </div>

  <!-- Document Body -->
  <main class="doc-wrap">
    <div class="breadcrumbs">
      <a href="/">mnr</a>
      ${
        isLearn
          ? `<span>/</span><a href="/learn/">learn</a>${doc.id !== "learn-hub" && doc.id !== "learn" ? `<span>/</span><span>${doc.id}</span>` : ""}`
          : isVerified
          ? `<span>/</span><a href="/verified/">verified</a>${doc.id !== "verified" ? `<span>/</span><span>${doc.id.replace("verified-", "")}</span>` : ""}`
          : `<span>/</span><a href="/docs/">docs</a>${
              doc.id === "hub"
                ? ""
                : (doc.category === "Wallets" || doc.id.startsWith("wallet-"))
                ? `<span>/</span><a href="/docs/connect-wallets/">wallets</a><span>/</span><span>${doc.navTitle.toLowerCase()}</span>`
                : `<span>/</span><span>${doc.id}</span>`
            }`
      }
    </div>

    <article class="prose">
      ${contentHtml}
    </article>
  </main>

  <div class="rule"></div>

  <!-- Footer -->
  <footer class="wrap" style="padding: 48px 32px;">
    <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 20px;">
      <div style="display: flex; align-items: center; gap: 10px; font-size: 14px;" class="muted">
        <span>mnr — an RPC network for Monero</span>
        <span>·</span>
        <a href="https://github.com/mnrnetwork/mnr" target="_blank" rel="noopener noreferrer" style="text-decoration: underline;">AGPL-3.0</a>
      </div>
      <div style="display: flex; gap: 24px; font-size: 14px;">
        <a href="/">Home</a>
        <a href="/learn/">Learn</a>
        <a href="/docs/">Docs Hub</a>
        <a href="/docs/method-policy/">Method Policy</a>
        <a href="/status/">Uptime</a>
        <a href="https://github.com/mnrnetwork/mnr" target="_blank" rel="noopener noreferrer">GitHub</a>
        <a href="https://x.com/intent/follow?screen_name=mnr_network" target="_blank" rel="noopener noreferrer">X</a>
      </div>
    </div>
  </footer>

  <script src="/search.js" defer></script>
  <script>
    (function () {
      var btn = document.getElementById('theme-toggle');
      var root = document.documentElement;
      function current() {
        var t = root.getAttribute('data-theme');
        if (t === 'light' || t === 'dark') return t;
        return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
      }
      btn.addEventListener('click', function () {
        var next = current() === 'dark' ? 'light' : 'dark';
        root.setAttribute('data-theme', next);
        try { localStorage.setItem('mnr-theme', next); } catch (e) {}
      });
    })();
  </script>
</body>
</html>`;
}

function generateHubHtml(): string {
  return `
    <h1 style="font-size: 42px; margin-bottom: 12px;">mnr Documentation</h1>
    <p style="font-size: 19px; color: var(--fg-2); margin-bottom: 24px;">
      What the verified proxy checks, the rules it follows toward the public nodes it uses, and where it is going.
    </p>

    <div style="background: var(--bg-alt); border: 1px solid var(--line); border-radius: 10px; padding: 14px 18px; font-size: 13.5px; color: var(--fg-2); margin-bottom: 32px; line-height: 1.5;">
      <strong>Entity Disambiguation:</strong> <strong>mnr</strong> stands for <strong>Monero Network Relay</strong> (<a href="https://mnr.network/" style="text-decoration: underline;">mnr.network</a> / <code>rpc.mnr.network</code>) &mdash; an open-source, Zero-KYC cryptographic RPC proxy for the Monero (XMR) blockchain. It is distinct from MTA Metro-North Railroad (MNR), the Ontario Ministry of Natural Resources (MNR), and the unrelated npm package <code>mnr</code> (official packages: <code>@mnrnetwork/*</code> and <code>mnr-network</code>).
    </div>

    <div class="hub-grid">
      <a href="/docs/how-it-works/" class="hub-card">
        <div style="display: flex; align-items: center; justify-content: space-between;">
          <h3>How mnr works</h3>
          <span class="tab-badge">Live</span>
        </div>
        <p>The seven rules toward public nodes, the upstream pool and quorum tip, what is verified and what is only annotated, and how to connect a stock wallet.</p>
        <div class="hub-card-meta">
          <span>Read how it works &rarr;</span>
        </div>
      </a>

      <a href="/docs/method-policy/" class="hub-card">
        <div style="display: flex; align-items: center; justify-content: space-between;">
          <h3>Method Policy & Verification</h3>
          <span class="tab-badge">Generated</span>
        </div>
        <p>Every Monero daemon method the relay serves, with its verification rule, cache bound, quorum and timeout. Generated from the relay's source code.</p>
        <div class="hub-card-meta">
          <span>Read the policy table &rarr;</span>
        </div>
      </a>

      <a href="/docs/roadmap/" class="hub-card">
        <div style="display: flex; align-items: center; justify-content: space-between;">
          <h3>Roadmap</h3>
          <span class="tab-badge">Stages 0&ndash;2</span>
        </div>
        <p>The verified proxy that is live today, the owned mesh with an SLA, and the permissionless operator network where node runners are paid in XMR for verified work.</p>
        <div class="hub-card-meta">
          <span>Read the roadmap &rarr;</span>
        </div>
      </a>

      <a href="/verified/" class="hub-card">
        <div style="display: flex; align-items: center; justify-content: space-between;">
          <h3>Independent Verification & Transparency</h3>
          <span class="tab-badge">Verified</span>
        </div>
        <p>Independent third-party node operators (Cake Wallet, Seth For Privacy, HashVault), external directory monitors (monero.fail), package registries, and weekly transparency logs.</p>
        <div class="hub-card-meta">
          <span>Read verification proofs &rarr;</span>
        </div>
      </a>

      <a href="https://github.com/mnrnetwork/mnr" class="hub-card" target="_blank" rel="noopener noreferrer">
        <div style="display: flex; align-items: center; justify-content: space-between;">
          <h3>Source code</h3>
          <span class="tab-badge">AGPL-3.0</span>
        </div>
        <p>The relay, the core verification crate with its fixtures and fuzz targets, and the full engineering plans behind each stage.</p>
        <div class="hub-card-meta">
          <span>github.com/mnrnetwork/mnr &rarr;</span>
        </div>
      </a>
    </div>

    <h2>Dedicated wallet guides</h2>
    <p>Step-by-step connection walkthroughs, Digest authentication configs, and onion/I2P routing for stock Monero wallets:</p>
    <div class="hub-grid" style="grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));">
      <a href="/docs/wallets/feather/" class="hub-card">
        <div style="display: flex; align-items: center; justify-content: space-between;">
          <h3>Feather Wallet</h3>
          <span class="tab-badge">Native Tor</span>
        </div>
        <p>Single-line URI format (user:password@host:port), port 443 auto-TLS, and native Tor.</p>
        <div class="hub-card-meta"><span>Read guide &rarr;</span></div>
      </a>
      <a href="/docs/wallets/cake-wallet/" class="hub-card">
        <div style="display: flex; align-items: center; justify-content: space-between;">
          <h3>Cake Wallet</h3>
          <span class="tab-badge">iOS & Android</span>
        </div>
        <p>Mobile setup, background sync pacing, and Orbot / Tor daemon toggling.</p>
        <div class="hub-card-meta"><span>Read guide &rarr;</span></div>
      </a>
      <a href="/docs/wallets/monero-gui/" class="hub-card">
        <div style="display: flex; align-items: center; justify-content: space-between;">
          <h3>Monero GUI</h3>
          <span class="tab-badge">Official GUI</span>
        </div>
        <p>Simple vs Advanced Remote Node mode, SOCKS5 proxy, and daemon SSL.</p>
        <div class="hub-card-meta"><span>Read guide &rarr;</span></div>
      </a>
      <a href="/docs/wallets/monerujo/" class="hub-card">
        <div style="display: flex; align-items: center; justify-content: space-between;">
          <h3>Monerujo</h3>
          <span class="tab-badge">Android</span>
        </div>
        <p>Port 443 auto-SSL, NetCipher Orbot integration, and node health testing.</p>
        <div class="hub-card-meta"><span>Read guide &rarr;</span></div>
      </a>
      <a href="/docs/wallets/cli/" class="hub-card">
        <div style="display: flex; align-items: center; justify-content: space-between;">
          <h3>CLI & RPC</h3>
          <span class="tab-badge">Headless</span>
        </div>
        <p>Command line flags, CA bundles on Linux/macOS/Windows, and monero-wallet-rpc.</p>
        <div class="hub-card-meta"><span>Read guide &rarr;</span></div>
      </a>
      <a href="/docs/wallets/ripley/" class="hub-card">
        <div style="display: flex; align-items: center; justify-content: space-between;">
          <h3>Ripley Terminal</h3>
          <span class="tab-badge">RipleyOS</span>
        </div>
        <p>Local view key scanning, Clearnet path-token uplink, and bulk get_blocks sync.</p>
        <div class="hub-card-meta"><span>Read guide &rarr;</span></div>
      </a>
    </div>

    <h2>Engineering notes</h2>
    <p>The plans behind each stage, rendered from the code repository with schedules and internal decisions left out. Long, specific, and the place to look when the short pages above are not enough.</p>
    <ul>
      <li><a href="/docs/stage0-mvp/">Stage 0: verified proxy over public nodes</a> &mdash; rules toward public nodes, upstream pool and quorum tip, what is verified, method policy, caching, auth and limits, architecture, risks.</li>
      <li><a href="/docs/stage1-gateway/">Stage 1: gateway architecture</a> &mdash; owned nodes on independent providers, the request path specification, node infrastructure, XMR billing and provisioning, testing and acceptance.</li>
      <li><a href="/docs/stage2-network/">Stage 2: network protocol</a> &mdash; operators, relayers and clients, trust boundaries, the protocol specification, the fault log and settlement, component design.</li>
    </ul>

    <h2>Reading order</h2>
    <ul>
      <li><strong>Using mnr:</strong> <a href="/docs/how-it-works/">How mnr works</a> covers what you get, what is verified, and how to point a wallet at it.</li>
      <li><strong>Running a public node:</strong> the <a href="/docs/how-it-works/#rules-toward-public-nodes">rules toward public nodes</a> say exactly how mnr treats your node and how to opt out.</li>
      <li><strong>Building on it:</strong> the <a href="/docs/method-policy/">method policy</a> is the per-method contract: what is cached, for how long, and what <code>Mnr-Verify</code> will say.</li>
      <li><strong>Where it goes:</strong> the <a href="/docs/roadmap/">roadmap</a> describes the two later stages and links to the full plans in the repository.</li>
    </ul>
  `;
}

/** GitHub-style heading ids so sections can be linked to. */
function slugify(text: string): string {
  return text
    .replace(/<[^>]+>/g, "")
    .replace(/&[a-z]+;|&#\d+;/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-");
}

function processMarkdown(raw: string): string {
  let html = marked.parse(raw) as string;
  html = html.replace(/<h([2-4])>([\s\S]*?)<\/h\1>/g, (_m, level, inner) => {
    return `<h${level} id="${slugify(inner)}">${inner}</h${level}>`;
  });
  html = html.replace(/<table>([\s\S]*?)<\/table>/g, (_match, inner) => {
    const firstRowMatch = inner.match(/<tr>([\s\S]*?)<\/tr>/);
    const thCount = firstRowMatch ? (firstRowMatch[1].match(/<th\b/g) || []).length : 0;
    let cls = "doc-table";
    if (thCount >= 7) cls += " table-ultra-wide";
    else if (thCount >= 5) cls += " table-wide";
    return `<div class="table-wrap"><table class="${cls}">${inner}</table></div>`;
  });
  return html;
}

/**
 * Keep the title, the italic subtitle and the listed `## N.` sections of an
 * engineering plan; drop the metadata table, every other section and any
 * line the filter names. Sections are matched by number so a renumbering
 * upstream is caught by the smoke check in `build()`.
 */
function filterPlan(md: string, f: PlanFilter): string {
  const out: string[] = [];
  let keep = true;
  let inPreamble = true;
  for (const line of md.split("\n")) {
    const h2 = line.match(/^## (\d+)\./);
    if (h2) {
      inPreamble = false;
      keep = f.keepSections.includes(Number(h2[1]));
      if (keep && out.length && out[out.length - 1] !== "---") out.push("---", "");
    }
    if (!keep) continue;
    if (inPreamble && (line.startsWith("|") || line === "---")) continue;
    if (f.dropLineIf?.some((re) => re.test(line))) continue;
    out.push(line);
  }
  let text = out.join("\n").replace(/\n{3,}/g, "\n\n").replace(/(---\n\n)+---/g, "---");
  for (const [re, to] of f.replace ?? []) text = text.replace(re, to);
  return text;
}

function generateSearchIndex(): string {
  const items: Array<{
    title: string;
    route: string;
    description: string;
    category: string;
    keywords: string[];
    featured?: boolean;
  }> = [];

  // 1. Add all documentation routes from DOCS
  for (const doc of DOCS) {
    items.push({
      title: doc.title,
      route: doc.route,
      description: doc.description,
      category: doc.category || (doc.badge === "Plan" ? "Plan" : doc.badge === "Protocol" ? "Protocol" : "Guide"),
      keywords: doc.keywords || [],
      featured: doc.featured || false,
    });
  }

  // 2. Add high-intent sub-sections & key RPC methods
  items.push(
    {
      title: "Get a free token",
      route: "/get-token/",
      description: "Generate a 100,000 WU/month free bearer token instantly without signup, email, or KYC.",
      category: "Tokens",
      keywords: ["free token", "generate token", "get token", "bearer token", "signup", "no-kyc"],
      featured: true,
    },
    {
      title: "Digest Authentication (<token>:x)",
      route: "/docs/connect-wallets/#authentication-the-token-goes-in-the-username-slot",
      description: "Stock Monero wallets authenticate using HTTP Digest; mnr extracts your bearer token from the username slot.",
      category: "Auth",
      keywords: ["digest auth", "http digest", "username slot", "password x", "credentials", "401 unauthorized"],
      featured: true,
    },
    {
      title: "Upstream Nodes & Live Telemetry",
      route: "/upstreams/",
      description: "Live status, tip height, latency, request caps, verified answers, fault logs, and operator opt-out rules for all Monero upstreams.",
      category: "Nodes",
      keywords: ["upstreams", "nodes", "status", "quorum", "fault log", "opt out", "telemetry", "health", "latency", "user-agent", "pool"],
      featured: true,
    },
    {
      title: "Operator Opt-Out (/.well-known/mnr-optout)",
      route: "/upstreams/#opt-out",
      description: "How public Monero node operators can opt out of mnr proxy traffic within 24 hours via well-known file or email.",
      category: "Nodes",
      keywords: ["opt-out", "operator", "well-known", "remove node", "block", "crawling"],
    },
    {
      title: "Tor Onion & I2P Endpoints",
      route: "/docs/connect-wallets/#tor-and-i2p-endpoints",
      description: "Connect over Tor at mnrrpcvbopaykx7um32r4iyamontteidypjd33fhzvuy2hwfu5c4ifad.onion:80 or I2P at mnr.i2p.",
      category: "Privacy",
      keywords: ["tor", "onion", "hidden service", "i2p", "b32.i2p", "socks5", "orbot", "port 80"],
      featured: true,
    },
    {
      title: "Mnr-Verify Response Header",
      route: "/docs/connect-wallets/#what-the-mnr-verify-header-tells-you",
      description: "Inspect header values: verified, quorum_verified, unverified_upstream, cached, or bypassed.",
      category: "Verification",
      keywords: ["mnr-verify", "header", "cryptographic proof", "quorum", "unverified", "verified"],
    },
    {
      title: "Work Units & Limits",
      route: "/docs/tokens/#what-is-a-work-unit",
      description: "Free tier offers 100k WU/mo at 20 req/min; Pro tier offers 5M WU/mo at 120 req/min for $9/mo paid in XMR.",
      category: "Billing",
      keywords: ["work units", "wu", "rate limit", "pro tier", "pricing", "cost", "free tier"],
    },
    {
      title: "Seven Rules Toward Public Nodes",
      route: "/docs/how-it-works/#rules-toward-public-nodes",
      description: "Read-only probing, opt-out via User-Agent or IP, fair scheduling, and zero disruption to public nodes.",
      category: "Nodes",
      keywords: ["rules", "public nodes", "opt-out", "crawling", "probing", "pool"],
    },
    {
      title: "get_block RPC Method",
      route: "/docs/method-policy/#get-block",
      description: "Fetch block header and transaction hashes; verified against block hash and upstream quorum.",
      category: "RPC Policy",
      keywords: ["get_block", "block", "hash", "json-rpc", "verification", "cache"],
    },
    {
      title: "get_info RPC Method",
      route: "/docs/method-policy/#get-info",
      description: "Daemon network status, top block height, and synchronized peers; annotated quorum verification.",
      category: "RPC Policy",
      keywords: ["get_info", "height", "target", "difficulty", "sync", "status"],
    },
    {
      title: "send_raw_transaction RPC Method",
      route: "/docs/method-policy/#send-raw-transaction",
      description: "Broadcast signed transaction to upstream nodes; always routed to live healthy upstreams, never cached.",
      category: "RPC Policy",
      keywords: ["send_raw_transaction", "broadcast", "tx", "relay", "spend"],
    },
    {
      title: "get_outs / get_outputs RPC Method",
      route: "/docs/method-policy/#get-outs",
      description: "Fetch ring decoy outputs; verified against cryptographic output indices.",
      category: "RPC Policy",
      keywords: ["get_outs", "get_outputs", "decoys", "ring signatures", "outs"],
    },
    {
      title: "get_fee_estimate RPC Method",
      route: "/docs/method-policy/#get-fee-estimate",
      description: "Query per-byte fee recommendations; cached for 60s with upstream quorum consistency check.",
      category: "RPC Policy",
      keywords: ["get_fee_estimate", "fees", "fee per byte", "dynamic fee"],
    }
  );

  return JSON.stringify(items, null, 2);
}

/** Last content date (YYYY-MM-DD) of the given files, or null when nothing
 *  is known about them. <lastmod> must be a real content date: stamping
 *  every URL with the build day taught crawlers to ignore it, so an unknown
 *  date is omitted instead.
 *
 *  Source of truth order: for files git considers committed and unmodified,
 *  the last commit date (`git log`) — stable across clean checkouts. When
 *  git sees any of the files as modified or untracked, fall back to the
 *  newest filesystem mtime date of those files so a single build produces a
 *  sitemap that matches what the session commits. */
function gitDate(...files: string[]): string | null {
  const existing = files.filter((f) => f && fs.existsSync(f));
  if (!existing.length) return null;
  const isoDate = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  let uncommitted = false;
  try {
    const st = execFileSync("git", ["status", "--porcelain", "--", ...existing], { encoding: "utf-8" }).trim();
    uncommitted = st.length > 0;
  } catch {
    uncommitted = false;
  }
  if (uncommitted) {
    const dates = existing.map((f) => isoDate(fs.statSync(f).mtime)).sort();
    return dates[dates.length - 1] ?? null;
  }
  try {
    const out = execFileSync("git", ["log", "-1", "--format=%cs", "--", ...existing], { encoding: "utf-8" }).trim();
    return /^\d{4}-\d{2}-\d{2}$/.test(out) ? out : null;
  } catch {
    return null;
  }
}

/** public/<route>index.html (+ .md mirror) for a site route like "/get-token/". */
const publicFiles = (route: string) => {
  const dir = path.join("public", route.replace(/^\/+/, ""));
  return [path.join(dir, "index.html"), path.join(dir, "index.md")];
};

function generateSitemap(): string {
  const urls: { loc: string; lastmod: string | null; changefreq: string; priority: string }[] = [];

  // 1. Core pages (both HTML and primary Markdown mirrors)
  const corePages = [
    { html: "https://mnr.network/", md: "https://mnr.network/index.md", freq: "weekly", p: "1.0", pMd: "0.95" },
    { html: "https://mnr.network/get-token/", md: "https://mnr.network/get-token/index.md", freq: "monthly", p: "0.9", pMd: "0.85" },
    { html: "https://mnr.network/upstreams/", md: "https://mnr.network/upstreams/index.md", freq: "daily", p: "0.9", pMd: "0.85" },
    { html: "https://mnr.network/status/", md: "https://mnr.network/status/index.md", freq: "daily", p: "0.7", pMd: "0.6" },
    { html: "https://mnr.network/verified/", md: "https://mnr.network/verified/index.md", freq: "weekly", p: "0.9", pMd: "0.85" },
    { html: "https://mnr.network/learn/", md: "https://mnr.network/learn/index.md", freq: "weekly", p: "0.9", pMd: "0.85" },
    { html: "https://mnr.network/docs/", md: "https://mnr.network/docs/index.md", freq: "weekly", p: "0.9", pMd: "0.85" },
  ];

  for (const page of corePages) {
    const lastmod = gitDate(...publicFiles(new URL(page.html).pathname));
    urls.push({ loc: page.html, lastmod, changefreq: page.freq, priority: page.p });
    urls.push({ loc: page.md, lastmod, changefreq: page.freq, priority: page.pMd });
  }

  // 2. Machine-readable context & discovery endpoints
  urls.push(
    { loc: "https://mnr.network/auth.md", lastmod: gitDate("public/auth.md"), changefreq: "weekly", priority: "0.85" },
    { loc: "https://mnr.network/llms.txt", lastmod: gitDate("public/llms.txt"), changefreq: "weekly", priority: "0.85" },
    { loc: "https://mnr.network/llms-full.txt", lastmod: gitDate("public/llms-full.txt"), changefreq: "weekly", priority: "0.80" }
  );

  // 3. Documentation sub-pages (both HTML and .md index)
  for (const doc of DOCS) {
    if (doc.id === "hub" || doc.id === "verified" || doc.id === "learn-hub") continue;
    const priority = doc.category === "Wallets" ? "0.85" : doc.category === "Learn" ? "0.85" : "0.8";
    const mdPriority = (parseFloat(priority) - 0.05).toFixed(2);
    const docDate = doc.sourceFile ? gitDate(doc.sourceFile) : gitDate(...publicFiles(doc.route));
    urls.push({
      loc: `https://mnr.network${doc.route}`,
      lastmod: docDate,
      changefreq: "monthly",
      priority,
    });
    urls.push({
      loc: `https://mnr.network${doc.route}index.md`,
      lastmod: docDate,
      changefreq: "monthly",
      priority: mdPriority,
    });
  }

  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls
  .map(
    (u) => `  <url>
    <loc>${u.loc}</loc>${u.lastmod ? `\n    <lastmod>${u.lastmod}</lastmod>` : ""}
    <changefreq>${u.changefreq}</changefreq>
    <priority>${u.priority}</priority>
  </url>`
  )
  .join("\n")}
</urlset>
`;
}

/** The weekly "what we verified, what we caught" posts: one markdown file
 *  per ISO week in content/verified/, generated by the private gates
 *  tooling from two relay snapshots (Stage 0 plan §7 weeks 5–6). Each
 *  becomes a page under /verified/<slug>/ and the index lists them newest
 *  first. Nothing here is hand-written except an optional intro paragraph
 *  the generator inlines. */
const VERIFIED_DIR = "content/verified";

function registerVerified(): void {
  const entries: { slug: string; title: string; description: string; date: string }[] = [];
  if (fs.existsSync(VERIFIED_DIR)) {
    const files = fs
      .readdirSync(VERIFIED_DIR)
      .filter((f) => /^\d{4}-w\d{2}\.md$/.test(f))
      .sort()
      .reverse();
    for (const f of files) {
      const slug = f.replace(/\.md$/, "");
      const raw = fs.readFileSync(path.join(VERIFIED_DIR, f), "utf-8");
      const title = (raw.match(/^# (.+)$/m)?.[1] ?? slug).trim();
      const description = (raw.match(/^<!-- description: (.+) -->$/m)?.[1] ?? title).trim();
      const date = raw.match(/^<!-- to: (\d{4}-\d{2}-\d{2}) -->$/m)?.[1] ?? "";
      entries.push({ slug, title, description, date });
      DOCS.push({
        id: `verified-${slug}`,
        route: `/verified/${slug}/`,
        sourceFile: path.join(VERIFIED_DIR, f),
        title,
        navTitle: title,
        badge: "Weekly",
        description,
        hiddenFromTabs: true,
        category: "Verified",
        keywords: ["verified", "weekly", "faults", "ejections", "upstreams", slug],
      });
    }
  }

  const index = [
    "# Independent Verification, Third-Party Provenance & Transparency Log",
    "",
    "mnr (**Monero Network Relay**) enforces a trust-minimized, Zero-KYC architecture. Answers returned to Monero wallets are verified against mathematical cryptographic proofs and independent multi-node quorum consensus. Clients and autonomous agents do not need to rely on first-party assertions or unverifiable claims.",
    "",
    "## 1. Independent Third-Party Upstream Nodes & Quorum Consensus",
    "",
    "The core consensus mechanism establishes quorum tip and response validity by querying independent public Monero nodes run by distinct third parties across multiple jurisdictions. These node operators are completely independent from mnr and each other:",
    "",
    "| Operator / Node | Organization / Website | Transport | Role in Consensus | Verification Mechanism |",
    "|---|---|---|---|---|",
    "| `cakewallet` | [Cake Wallet](https://cakewallet.com) (`node.cakewallet.com`) | HTTPS | Tip quorum & outputs | Hash recomputation & 2-node consensus |",
    "| `sethforprivacy` | [Seth For Privacy](https://sethforprivacy.com) | HTTP | Tip quorum & consensus | Recomputed block/txid hashes |",
    "| `hashvault` | [HashVault Mining Pool](https://hashvault.pro) | HTTP | Tip quorum & block data | Block header chain linkage |",
    "| `boldsuck-de` / `berlin` | [BoldSuck Monero Nodes](https://boldsuck.de) | HTTP | European tip quorum | 5-node agreement & hash check |",
    "| `stormycloud` | [StormyCloud Inc 501(c)(3)](https://stormycloud.org) | HTTP | US privacy infrastructure | Quorum tip agreement |",
    "| `stackwallet` | [Stack Wallet / Cypher Stack](https://stackwallet.com) | HTTP | Active quorum & fast sync | Header chain matching & hash check |",
    "| `monerodevs-2` / `3` | [MoneroDevs Community](https://node.monerodevs.org) | HTTP | Developer community pool | Quorum consensus & tip height |",
    "| `monerujo` | [Monerujo Android Wallet](https://www.monerujo.app) | HTTP | Mobile community node | Block header matching |",
    "| `privacyx` | [PrivacyX Infrastructure](https://privacyx.io) | HTTPS | Independent relay pool | Quorum consensus agreement |",
    "| `own-1` | mnr dedicated infrastructure (`node.kyc.rip`) | HTTP (WireGuard) | Owned fallback & heavy streams | Local Monero daemon full verification |",
    "",
    "Because these upstreams are operated by prominent, verifiable third-party organizations and privacy advocates, consensus agreement cannot be forged without compromising a distributed majority of independent entities.",
    "",
    "## 2. Independent Public Node Registries & Network Monitors",
    "",
    "mnr's dedicated node infrastructure is publicly listed and independently crawled, scored, and monitored by third-party community monitors:",
    "",
    "- **[monero.fail](https://monero.fail)**: The canonical open-source Monero public node registry and network monitor. mnr's dedicated full node (`node.kyc.rip:18081`) is crawled every few minutes for height, latency, and restricted RPC compliance.",
    "- **[nodes.monero.ninja](https://nodes.monero.ninja)**: Community-run public node monitor indexing Monero daemon health.",
    "",
    "## 3. Independent Package Registries & Code Provenance",
    "",
    "mnr is free open-source software (AGPL-3.0). Packages, specifications, and binaries are published to independent global registries with full source code:",
    "",
    "- **GitHub**: [github.com/mnrnetwork/mnr](https://github.com/mnrnetwork/mnr) (Full source, Git commit history, CI tests, fuzz fixtures)",
    "- **Rust (crates.io)**: [`crates.io/crates/mnr`](https://crates.io/crates/mnr), [`mnr-relay`](https://crates.io/crates/mnr-relay), [`mnr-core`](https://crates.io/crates/mnr-core)",
    "- **Python (PyPI)**: [`pypi.org/project/mnr/`](https://pypi.org/project/mnr/)",
    "- **Node.js (npm)**: [`npmjs.com/package/mnr-network`](https://www.npmjs.com/package/mnr-network) under the verified organization [`@mnrnetwork`](https://www.npmjs.com/org/mnrnetwork)",
    "",
    "## 4. Cryptographic Verifiability vs. First-Party Trust",
    "",
    "Traditional RPC services (such as centralized Web3 node aggregators) ask clients to trust their brand and attestations. mnr inverts this model:",
    "",
    "1. **Mathematical Block Verification**: The proxy recomputes SHA-256 and RandomX block hashes directly from raw binary blobs before forwarding to wallets. If any upstream returns an altered block, the hash fails and the response is rejected.",
    "2. **Cryptographic Transaction Hashing**: Transaction blobs from `/get_transactions` are hashed and matched against the requested txids.",
    "3. **Transparent Operator Log**: Node operators can independently verify mnr's traffic in their own server logs: every request identifies itself with `User-Agent: mnr-relay/0.x (+https://mnr.network/upstreams)`. Operators see our real-time request pacing adhering to strict 5 req/s caps.",
    "",
    "## 5. Weekly Verification & Transparency Log",
    "",
    "Every week the relay's public numbers are captured, and the difference is recorded here: how many answers were verified, which nodes served invalid data and were ejected, which operators opted out, and pool changes.",
    "",
    entries.length ? "" : "_Weekly snapshot comparisons run continuously. View real-time live telemetry on the [Upstreams page](/upstreams/)._",
    ...entries.map((e) => `- [${e.title}](/verified/${e.slug}/)${e.date ? ` — through ${e.date}` : ""}`),
    "",
  ].join("\n");

  fs.mkdirSync("public/verified", { recursive: true });
  const indexDoc: DocMeta = {
    id: "verified",
    route: "/verified/",
    title: "Independent Verification & Transparency Log",
    navTitle: "Verified weekly",
    badge: "Verified",
    description:
      "Independent third-party node operators, external directory listings on monero.fail, package registries, cryptographic verification proofs, and weekly audit logs.",
    hiddenFromTabs: true,
    category: "Verified",
    keywords: ["verified", "independent verification", "third-party", "monero.fail", "upstreams", "faults", "ejections", "transparency"],
    featured: true,
    ogImage: "https://mnr.network/og-v2.png",
  };
  DOCS.push(indexDoc);
  fs.writeFileSync("public/verified/index.html", renderHtmlLayout(indexDoc, processMarkdown(index)));
  fs.writeFileSync("public/verified/index.md", index);
  console.log(`✓ Created public/verified/index.html and index.md (${entries.length} weeks)`);
}

function build() {
  console.log("Building onsite documentation...");
  registerVerified();

  // Engineering plans: refresh the vendored copies from the code repo when
  // it is checked out next to this one, then keep only the public sections.
  for (const doc of DOCS) {
    if (!doc.plan || !doc.sourceFile) continue;
    if (fs.existsSync(doc.plan.upstream)) {
      let upstream = fs.readFileSync(doc.plan.upstream, "utf-8");
      for (const [re, to] of doc.plan.vendorReplace ?? []) upstream = upstream.replace(re, to);
      fs.writeFileSync(doc.sourceFile, upstream);
      console.log(`✓ Refreshed ${doc.sourceFile} from ${doc.plan.upstream}`);
    }
    const raw = fs.readFileSync(doc.sourceFile, "utf-8");
    const found = [...raw.matchAll(/^## (\d+)\./gm)].map((m) => Number(m[1]));
    for (const n of doc.plan.keepSections) {
      if (!found.includes(n)) throw new Error(`${doc.sourceFile}: section ${n} not found (renumbered upstream?)`);
    }
  }

  if (fs.existsSync(METHOD_POLICY_SOURCE)) {
    fs.copyFileSync(METHOD_POLICY_SOURCE, "content/method-policy.md");
    console.log(`✓ Refreshed content/method-policy.md from ${METHOD_POLICY_SOURCE}`);
  } else {
    console.log("· ../mnr not found, using the vendored content/method-policy.md");
  }

  // 1. Build Hub (/docs/)
  const hubDoc = DOCS.find((d) => d.id === "hub")!;
  const hubHtml = renderHtmlLayout(hubDoc, generateHubHtml());
  fs.mkdirSync("public/docs", { recursive: true });
  fs.writeFileSync("public/docs/index.html", hubHtml);
  console.log("✓ Created public/docs/index.html");

  // 2. Build Sub-Docs
  for (const doc of DOCS) {
    if (!doc.sourceFile) continue;
    let rawMd = fs.readFileSync(doc.sourceFile, "utf-8");
    if (doc.plan) {
      rawMd = filterPlan(rawMd, doc.plan);
      // Title and subtitle first, then the lead, then the sections.
      const cut = rawMd.indexOf("\n\n");
      rawMd = `${rawMd.slice(0, cut)}\n\n> ${doc.plan.lead}\n${rawMd.slice(cut)}`;
    }
    const parsedHtml = processMarkdown(rawMd);
    const pageHtml = renderHtmlLayout(doc, parsedHtml);

    const outDir = path.join("public", doc.route);
    fs.mkdirSync(outDir, { recursive: true });
    fs.writeFileSync(path.join(outDir, "index.html"), pageHtml);
    fs.writeFileSync(path.join(outDir, "index.md"), rawMd);
    console.log(`✓ Created ${path.join(outDir, "index.html")} and index.md`);
  }

  // 3. Generate Sitemap (/sitemap.xml)
  const sitemapXml = generateSitemap();
  fs.writeFileSync("public/sitemap.xml", sitemapXml);
  console.log("✓ Updated public/sitemap.xml");

  // 4. Generate Search Index (/search-index.json)
  const searchIndexJson = generateSearchIndex();
  fs.writeFileSync("public/search-index.json", searchIndexJson);
  console.log("✓ Created public/search-index.json");

  console.log("Done building all documentation pages!");
}

build();
