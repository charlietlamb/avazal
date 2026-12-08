import { resolve } from "node:path";
import { percentile } from "@avazal/testing/percentile";

const WARMUP = 10;
const RUNS = 100;
const HOST = "127.0.0.1";
const RPC = "/api/ledger/v1/inbox.list";
const SESSION = "avazal.session_token=synthetic";
const COOKIE = "fixture=proxy; Path=/";
const files = [
  "/v1/mail/image/fixture",
  "/v1/links/icon",
  "/v1/links/image",
  "/v1/agents/pictures/fixture",
  "/v1/chat/workspaces/fixture/files/example",
];

const cases = [
  { path: RPC, rpc: true },
  { path: RPC, rpc: true, body: JSON.stringify({ text: "x".repeat(65_536) }) },
  { path: "/api/ledger/auth/oauth2/authorize", strip: true },
  {
    path: "/api/ledger/auth/oauth2/token",
    strip: true,
    body: "grant_type=authorization_code",
  },
  {
    path: "/.well-known/oauth-authorization-server/api/ledger/auth",
    strip: true,
  },
  ...[
    "/api/ledger/github/setup",
    "/api/ledger/linear/setup",
    "/api/ledger/linear/connect",
    "/api/ledger/slack/callback",
    "/api/ledger/auth/oauth2/callback/github-ledger",
    "/api/ledger/auth/oauth2/callback/linear-ledger",
    "/api/proxy-fixture",
    "/v1/proxy-fixture",
    "/workspace/proxy-fixture",
    "/.well-known/proxy-fixture",
    ...files,
  ].map((path) => ({ path })),
];

interface Scenario {
  readonly body?: string;
  readonly path: string;
  readonly rpc?: boolean;
  readonly strip?: boolean;
}

const responseOf = (
  path: string,
  method: string,
  bytes: number,
  session: boolean
) => JSON.stringify({ path, method, bytes, session, fixture: "web-proxy" });

const upstream = Bun.serve({
  hostname: HOST,
  port: 0,
  async fetch(request) {
    const { pathname, search } = new URL(request.url);
    return new Response(
      responseOf(
        pathname + search,
        request.method,
        (await request.arrayBuffer()).byteLength,
        request.headers.get("cookie") === SESSION
      ),
      { headers: { "set-cookie": COOKIE } }
    );
  },
});

const summarize = (times: readonly number[]) => ({
  p50: percentile(times, 0.5),
  p95: percentile(times, 0.95),
});

const measure = async (web: string, scenario: Scenario) => {
  const body = scenario.body ?? (scenario.rpc ? '{"limit":25}' : undefined);
  const method = body === undefined ? "GET" : "POST";
  const path = `${scenario.path}?probe=fixture`;
  const forwarded = scenario.rpc ? path.slice("/api/ledger".length) : path;
  const expected = responseOf(
    forwarded,
    method,
    Buffer.byteLength(body ?? ""),
    true
  );
  const headers = { cookie: SESSION, origin: web };
  const pairs = { direct: [] as number[], proxy: [] as number[] };
  const once = async (mode: keyof typeof pairs) => {
    const url =
      mode === "direct" ? new URL(forwarded, upstream.url) : `${web}${path}`;
    const started = performance.now();
    const res = await fetch(url, { body, headers, method, redirect: "manual" });
    const text = await res.text();
    const ms = performance.now() - started;
    const cookie = mode === "proxy" && (scenario.rpc || scenario.strip);
    if (
      res.status !== 200 ||
      text !== expected ||
      res.headers.get("set-cookie") !== (cookie ? null : COOKIE)
    ) {
      throw new Error(
        `${mode} ${scenario.path}: unexpected response ${res.status}`
      );
    }
    return ms;
  };
  for (let i = -WARMUP; i < RUNS; i++) {
    for (const mode of (i % 2 === 0
      ? ["direct", "proxy"]
      : ["proxy", "direct"]) as (keyof typeof pairs)[]) {
      const ms = await once(mode);
      if (i >= 0) {
        pairs[mode].push(ms);
      }
    }
  }
  return {
    path: scenario.path,
    method,
    bytes: Buffer.byteLength(body ?? ""),
    direct: summarize(pairs.direct),
    proxy: summarize(pairs.proxy),
    overhead: summarize(
      pairs.proxy.map((ms, i) => ms - (pairs.direct[i] ?? 0))
    ),
  };
};

const entry = resolve(
  process.argv[2] ?? `${import.meta.dir}/../../.output/server/index.mjs`
);
const probe = Bun.serve({
  hostname: HOST,
  port: 0,
  fetch: () => new Response(),
});
const port = probe.port;
probe.stop(true);
const web = `http://${HOST}:${port}`;
const local = upstream.url.origin;
const child = Bun.spawn(["node", entry], {
  env: {
    HOST,
    PORT: String(port),
    AUTH_SERVER_URL: local,
    AUTH_TRUSTED_ORIGINS: web,
    LEDGER_API_URL: local,
  },
  stderr: "inherit",
});
try {
  for (let attempts = 0; ; attempts++) {
    if (child.exitCode !== null || attempts === 100) {
      throw new Error("Local web server did not start");
    }
    if (
      await fetch(web, { redirect: "manual" }).then(
        () => true,
        () => false
      )
    ) {
      break;
    }
    await Bun.sleep(50);
  }
  const results: Awaited<ReturnType<typeof measure>>[] = [];
  for (const scenario of cases) {
    results.push(await measure(web, scenario));
  }
  console.log(JSON.stringify({ warmup: WARMUP, runs: RUNS, results }, null, 2));
} finally {
  child.kill();
  await child.exited;
  upstream.stop(true);
}
