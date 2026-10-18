import { browserSession, type CookieJar } from "@avazal/testing/auth-session";

const env = (name: string) => {
  const value = process.env[name];
  if (!value) {
    throw new Error(`${name} is required`);
  }
  return value;
};

const SERVER = env("BETTER_AUTH_URL");
const WEB = env("WEB_URL");
const FAKE_CONTROL = env("FAKE_CONTROL_URL");
const SIGNER = env("SIGNER_URL");
const SERVER_LOG = env("SERVER_LOG");
const AUDIENCE = env("GMAIL_PUSH_AUDIENCE");
const INVOKER = env("GMAIL_PUSH_SERVICE_ACCOUNT");
const SENDS = Number(process.env.SENDS ?? 20);
const SWEEP_LANE = process.env.SWEEP_LANE === "1";
const BUDGET_SECONDS = 12;
const SERVER_ENTRY = new URL("../../src/server.ts", import.meta.url).pathname;
const failures: string[] = [];
const verdict = (passed: boolean, label: string) => {
  if (!passed) {
    failures.push(label);
  }
  return passed ? "PASS" : "FAIL";
};
const SWEEP_BUDGET_SECONDS = 360;

const sleep = (millis: number) => Bun.sleep(millis);

const until = async <A>(
  probe: () => Promise<A | undefined>,
  limitMs: number
) => {
  const start = performance.now();
  for (;;) {
    const value = await probe();
    if (value !== undefined) {
      return value;
    }
    if (performance.now() - start > limitMs) {
      throw new Error("timed out");
    }
    await sleep(100);
  }
};

let server: ReturnType<typeof Bun.spawn> | undefined;
const startServer = async () => {
  server = Bun.spawn(["bun", "run", SERVER_ENTRY], {
    stdout: Bun.file(SERVER_LOG),
    stderr: Bun.file(`${SERVER_LOG}.err`),
    env: process.env,
  });
  await until(
    () =>
      fetch(`${SERVER}/healthz`)
        .then((response) => (response.ok ? true : undefined))
        .catch(() => undefined),
    30_000
  );
};

const session = browserSession((request) => fetch(request), SERVER, WEB);

const connect = async () => {
  await session.post("/api/auth/sign-up/email", {
    email: "push@acme.test",
    password: "correct-horse-battery",
    name: "Push",
  });
  await session.post("/api/auth/organization/create", {
    name: "Acme",
    slug: "push",
  });
  const started = await session.post("/api/auth/oauth2/link", {
    providerId: "gmail",
    callbackURL: `${WEB}/inbox`,
  });
  const { url } = (await started.json()) as { url: string };
  const state = new URL(url).searchParams.get("state") ?? "";
  await session.get(`/api/auth/oauth2/callback/gmail?code=push&state=${state}`);
};

interface StoredEvent {
  readonly payload: { readonly status?: { readonly _tag: string } };
  readonly seq: number;
  readonly type: string;
}

const listEvents = async (accountId: string, after: number) => {
  const response = await session.get(
    `/v1/mail/events/list?accountId=${accountId}&after=${after}`
  );
  return ((await response.json()) as { events: StoredEvent[] }).events;
};

interface Hint {
  readonly accountId: string;
  readonly at: number;
  readonly seq: number;
}

const hints: Hint[] = [];
let streaming = true;
const followHints = async (jar: CookieJar) => {
  while (streaming) {
    try {
      const response = await fetch(`${SERVER}/v1/mail/events`, {
        headers: { cookie: jar.header() },
      });
      const reader = (response.body as ReadableStream<Uint8Array>).getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      for (;;) {
        const chunk = await reader.read();
        if (chunk.done) {
          break;
        }
        buffer += decoder.decode(chunk.value);
        const frames = buffer.split("\n\n");
        buffer = frames.pop() ?? "";
        for (const frame of frames) {
          if (frame.startsWith("data: ")) {
            hints.push({ ...JSON.parse(frame.slice(6)), at: Date.now() });
          }
        }
      }
    } catch {
      await sleep(250);
    }
  }
};

const push = async (historyId: number) => {
  const token = await fetch(
    `${SIGNER}/sign?audience=${encodeURIComponent(AUDIENCE)}&email=${encodeURIComponent(INVOKER)}`
  ).then((response) => response.text());
  const response = await fetch(`${SERVER}/webhooks/gmail`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      message: {
        data: Buffer.from(
          JSON.stringify({ emailAddress: "owner@example.com", historyId })
        ).toString("base64"),
      },
    }),
  });
  return response.status;
};

const deliver = async (subject: string) =>
  (await fetch(`${FAKE_CONTROL}/deliver?subject=${subject}`).then((response) =>
    response.json()
  )) as { historyId: number; internalDate: number };

const percentile = (values: number[], p: number) => {
  const sorted = [...values].sort((a, b) => a - b);
  return (
    sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))] ?? 0
  );
};

process.on("exit", () => server?.kill(9));
await startServer();
await connect();
const mailbox = await until(async () => {
  const rows =
    await Bun.$`psql ${env("DATABASE_URL")} -Atc "select id || '|' || status from mail_accounts"`.text();
  const [id, status] = rows.trim().split("|");
  return status === "Live" ? id : undefined;
}, 60_000);
console.log(`mailbox ${mailbox} is Live`);

const follower = followHints(session.jar);
await sleep(500);

const latencies: number[] = [];
for (let index = 0; index < SENDS; index += 1) {
  const seen = hints.length;
  const delivered = await deliver(`push-${index}`);
  const status = await push(delivered.historyId);
  const hint = await until(
    async () =>
      hints.slice(seen).find((candidate) => candidate.accountId === mailbox),
    15_000
  );
  latencies.push((hint.at - delivered.internalDate) / 1000);
  if (status !== 204) {
    throw new Error(`webhook returned ${status}`);
  }
  await sleep(500);
}
const p95 = percentile(latencies, 0.95);
console.log(
  `sse latency samples=${latencies.length} p50=${percentile(latencies, 0.5).toFixed(2)}s p95=${p95.toFixed(2)}s max=${Math.max(...latencies).toFixed(2)}s budget<=${BUDGET_SECONDS}s ${verdict(p95 <= BUDGET_SECONDS, "latency")}`
);

await sleep(1000);
const lastSeq = Math.max(
  ...hints.filter((h) => h.accountId === mailbox).map((h) => h.seq)
);
server?.kill(9);
await server?.exited;
await deliver("missed-a");
const missedB = await deliver("missed-b");
await startServer();
await push(missedB.historyId);
const reconnected = await until(
  async () =>
    hints.find((hint) => hint.accountId === mailbox && hint.seq > lastSeq),
  30_000
);
const missed = await listEvents(mailbox, lastSeq);
const missedTypes = missed.map((event) => event.type);
const recovered =
  missedTypes.filter((type) => type === "message.synced").length === 2;
console.log(
  `lane 2: killed server at seq ${lastSeq}, reconnected hint seq ${reconnected.seq}, pulled ${missed.length} events after ${lastSeq}: ${missedTypes.join(",")} ${verdict(recovered, "reconnect")}`
);

if (SWEEP_LANE) {
  const before = (await listEvents(mailbox, 0)).length;
  const started = Date.now();
  await deliver("sweep-only");
  await until(
    async () => {
      const events = await listEvents(mailbox, 0);
      return events
        .slice(before)
        .some((event) => event.type === "message.synced")
        ? true
        : undefined;
    },
    (SWEEP_BUDGET_SECONDS + 30) * 1000
  );
  const seconds = (Date.now() - started) / 1000;
  console.log(
    `lane 1: sweep delivered a pushless message in ${seconds.toFixed(0)}s budget<=${SWEEP_BUDGET_SECONDS}s ${verdict(seconds <= SWEEP_BUDGET_SECONDS, "sweep")}`
  );
}

streaming = false;
await Promise.race([follower, sleep(500)]);
process.exit(failures.length === 0 ? 0 : 1);
