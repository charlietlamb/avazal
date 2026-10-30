// Benchmarks Slack initial-import wall-clock under the real rate-limit model
// (packages/slack/src/tiers.ts). Discrete-event sim: each method has one token
// bucket shared across all channels (Slack limits are per-method-per-workspace),
// so parallelism across channels does NOT bypass the history bucket.
import { Duration } from "effect";
import { budgetOf, UNLISTED_PAGE_LIMIT } from "../src/tiers";

interface Scenario {
  historyIntervalMs?: number;
  historyPage?: number;
  listed: boolean;
  name: string;
}

interface Workspace {
  channels: number;
  msgsPerChannel: number;
  repliesPerThread: number;
  threadFraction: number;
  users: number;
}

const ms = (d: Duration.Duration) => Duration.toMillis(d);
const interval = (method: Parameters<typeof budgetOf>[0], listed: boolean) =>
  ms(budgetOf(method, listed).interval);
const pageOf = (listed: boolean, asked: number, override?: number) =>
  override ?? (listed ? asked : Math.min(asked, UNLISTED_PAGE_LIMIT));

// Simulate a per-method bucket: returns the finish time of the Nth call when
// calls are serialized at `intervalMs` starting from t=0 (first call is "free").
const serial = (calls: number, intervalMs: number, latencyMs: number) =>
  calls <= 0 ? 0 : (calls - 1) * intervalMs + latencyMs;

const run = (
  ws: Workspace,
  s: Scenario,
  opts: { depth: number; latencyMs: number }
) => {
  const listed = s.listed;
  const histInt =
    s.historyIntervalMs ?? interval("conversations.history", listed);
  const histPage = pageOf(listed, 100, s.historyPage);
  const replyInt =
    s.historyIntervalMs ?? interval("conversations.replies", listed);
  const replyPage = pageOf(listed, 200, s.historyPage);

  // 1) conversations.list (tier2) to discover channels — paginate 1000/page.
  const listCalls = Math.max(1, Math.ceil(ws.channels / 1000));
  const tList = serial(
    listCalls,
    interval("conversations.list", listed),
    opts.latencyMs
  );

  // 2) users.list (tier2) for the directory — 200/page.
  const userCalls = Math.max(1, Math.ceil(ws.users / 200));
  const tUsers = serial(
    userCalls,
    interval("users.list", listed),
    opts.latencyMs
  );

  // 3) conversations.history: fetch newest `depth` msgs per channel, recent-first.
  //    pages per channel = ceil(depth / histPage); all share ONE bucket.
  const pagesPerChannel = Math.ceil(opts.depth / histPage);
  const histCalls = ws.channels * pagesPerChannel;
  const tHistoryFull = serial(histCalls, histInt, opts.latencyMs);
  // "relatively full" = first page of EVERY channel (newest msgs everywhere).
  const tFirstPageAll = serial(ws.channels, histInt, opts.latencyMs);

  // 4) conversations.replies for threads in the fetched window.
  const threads = Math.round(ws.channels * opts.depth * ws.threadFraction);
  const replyCalls =
    threads * Math.max(1, Math.ceil(ws.repliesPerThread / replyPage));
  const tReplies = serial(replyCalls, replyInt, opts.latencyMs);

  // history + replies share nothing else; list/users run in parallel buckets.
  const totalMsgs = ws.channels * opts.depth;
  const tUsable = Math.max(tList, tFirstPageAll); // can show channels + newest msgs
  const tComplete = Math.max(tList, tUsers, tHistoryFull, tReplies);
  return {
    s: s.name,
    totalMsgs,
    histCalls,
    replyCalls,
    tUsable,
    tFirstPageAll,
    tHistoryFull,
    tReplies,
    tComplete,
  };
};

const fmt = (msv: number) => {
  if (msv < 1000) {
    return `${Math.round(msv)}ms`;
  }
  if (msv < 60_000) {
    return `${(msv / 1000).toFixed(1)}s`;
  }
  return `${(msv / 60_000).toFixed(1)}min`;
};

const workspaces: Record<string, Workspace> = {
  "small (20ch x ~3k)": {
    channels: 20,
    msgsPerChannel: 3000,
    threadFraction: 0.15,
    repliesPerThread: 8,
    users: 100,
  },
  "medium (100ch x ~3k)": {
    channels: 100,
    msgsPerChannel: 3000,
    threadFraction: 0.15,
    repliesPerThread: 8,
    users: 500,
  },
  "large (300ch x ~5k)": {
    channels: 300,
    msgsPerChannel: 5000,
    threadFraction: 0.15,
    repliesPerThread: 8,
    users: 3000,
  },
};

const scenarios: Scenario[] = [
  { name: "A. OAuth non-Marketplace (today)", listed: false },
  { name: "B. OAuth Marketplace-listed (tier3)", listed: true },
  {
    name: "C. Web client (xoxc, ~5/s, 100/pg)",
    listed: true,
    historyIntervalMs: 200,
    historyPage: 100,
  },
];

const USABLE_DEPTH = 50; // newest N/channel for the first usable view
const DEEP_DEPTH = 2000; // full-ish history per channel (thousands)
const LATENCY = 150; // per-request network latency

for (const [wname, ws] of Object.entries(workspaces)) {
  console.log(`\n=== ${wname} ===`);
  for (const s of scenarios) {
    const u = run(ws, s, { depth: USABLE_DEPTH, latencyMs: LATENCY });
    const d = run(ws, s, { depth: DEEP_DEPTH, latencyMs: LATENCY });
    console.log(
      `${s.name.padEnd(38)} usable(newest ${USABLE_DEPTH}/ch): ${fmt(u.tUsable).padStart(7)}` +
        `   deep(${DEEP_DEPTH}/ch msgs): ${fmt(d.tHistoryFull).padStart(8)}` +
        `   deep+threads: ${fmt(d.tComplete).padStart(8)}`
    );
  }
}
