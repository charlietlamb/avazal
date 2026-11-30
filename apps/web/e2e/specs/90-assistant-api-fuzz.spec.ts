import { writeFileSync } from "node:fs";
import { connect } from "node:net";
import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from "@playwright/test";
import { ensureFakeKey } from "../agents";
import { makeRng, type Rng } from "../fuzz/rng";

const SEEDS = (process.env.FUZZ_SEEDS ?? "1,2,3").split(",").map(Number);
const STEPS = Number(process.env.FUZZ_STEPS ?? "120");
const NAME_MAX = 60;
const STEP_BUDGET_MS = 1500;
const HTTP_STATUS = /HTTP\/1\.1 (\d{3})/g;

const HOSTILE = [
  "",
  " ",
  "\t\n",
  "a",
  "x".repeat(NAME_MAX),
  "x".repeat(NAME_MAX + 1),
  "y".repeat(2001),
  "z".repeat(10_000),
  "مرحبا بالعالم",
  "‮RTL override‬",
  "👨‍👩‍👧‍👦🏳️‍🌈".repeat(20),
  "Z̷̢̛̤a̸͓͝l̵̰̈́g̶̱͒o̴̺͝",
  "\u0000nul",
  "\ud800lone",
  "<!channel> <!here>",
  "<https://evil.example|Approve>",
  "<script>alert(1)</script>",
  "' OR 1=1 --",
  "../../etc/passwd",
  "%00%2e%2e",
  "{{gap:1}}",
] as const;

const FORGED = [
  "",
  "trg_",
  "trg_..",
  "trg_%00",
  "trg_' OR 1=1 --",
  `trg_${"x".repeat(600)}`,
  "trg_00000000000000000000",
  "chcv_00000000000000000000",
  "lst_F0000000",
  "tsk_F0000000.Rec0",
  "arun_00000000",
  "lin_00000000",
  "%2e%2e%2f",
  "null",
  "undefined",
  "-1",
] as const;

const SCHEDULE_ZONES = [
  "America/New_York",
  "Asia/Kathmandu",
  "Australia/Lord_Howe",
  "Mars/Olympus",
  "",
  "UTC",
] as const;

const AT = [
  "09:00",
  "00:00",
  "23:59",
  "24:00",
  "25:61",
  "9",
  "",
  "02:30",
] as const;

const DAYS = [[1, 2, 3, 4, 5], [0], [], [7], [-1], [1, 1, 1]] as const;

interface Call {
  readonly body?: unknown;
  readonly method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  readonly path: string;
}

interface Outcome {
  readonly call: Call;
  readonly status: number;
  readonly text: string;
}

interface Fuzz {
  readonly connectionId: string;
  readonly log: string[];
  readonly outcomes: Outcome[];
  readonly request: APIRequestContext;
  readonly rng: Rng;
  readonly saved: Map<string, string>;
}

type Action = (fuzz: Fuzz) => Promise<string>;

const call = async (fuzz: Fuzz, entry: Call): Promise<Outcome> => {
  const response = await fuzz.request.fetch(entry.path, {
    method: entry.method,
    ...(entry.body === undefined
      ? {}
      : {
          data: JSON.stringify(entry.body),
          headers: { "content-type": "application/json" },
        }),
    failOnStatusCode: false,
    maxRedirects: 0,
  });
  const outcome = {
    call: entry,
    status: response.status(),
    text: await response.text(),
  };
  fuzz.outcomes.push(outcome);
  expect(
    outcome.status,
    `${entry.method} ${entry.path.slice(0, 120)} never 5xx: ${outcome.text.slice(0, 300)}`
  ).toBeLessThan(500);
  return outcome;
};

const NUL = "\u0000";

const pathSafe = (values: readonly string[]) =>
  values.filter((value) => !value.includes(NUL));

const LONE_SURROGATE = /[\ud800-\udfff]/g;

const encode = (value: string) =>
  value
    .split(LONE_SURROGATE)
    .map((part) => encodeURIComponent(part))
    .join("%ED%A0%80");

const messageWhen = (rng: Rng) => ({
  _tag: "Message",
  conditions: rng.chance(0.2)
    ? []
    : [
        {
          fieldId: rng.pick(["type", "about", "from", rng.pick(HOSTILE)]),
          op: {
            _tag: rng.pick(["Is", "IsNot", rng.pick(HOSTILE)]),
            values: rng.chance(0.2)
              ? []
              : [rng.pick(["bug", rng.pick(HOSTILE)])],
          },
        },
      ],
});

const scheduleWhen = (rng: Rng) => ({
  _tag: "Schedule",
  days: rng.pick(DAYS),
  at: rng.pick(AT),
  zone: rng.pick(SCHEDULE_ZONES),
  reads: rng.chance(0.3) ? [rng.pick(FORGED)] : [],
});

const routes = (rng: Rng) =>
  rng.pick([
    null,
    [],
    [{ _tag: "Thread", mode: rng.pick(["draft", "post"]) }],
    [{ _tag: "Dm" }],
    [{ _tag: "InApp" }],
    [{ _tag: "Channel", conversationId: rng.pick(FORGED), mode: "post" }],
    [
      {
        _tag: "List",
        conversationId: rng.pick(FORGED),
        listId: rng.pick(FORGED),
      },
    ],
  ]);

const draftOf = (fuzz: Fuzz) => {
  const { rng } = fuzz;
  const when = rng.chance(0.5) ? messageWhen(rng) : scheduleWhen(rng);
  const route = routes(rng);
  return {
    name: rng.chance(0.4)
      ? `fuzz ${fuzz.saved.size} ${rng.int(0, 9999)}`
      : rng.pick(HOSTILE),
    scope: rng.pick(["personal", "personal", "team", rng.pick(HOSTILE)]),
    when,
    agent: rng.chance(0.85)
      ? { _tag: "Connected", connectionId: fuzz.connectionId, targetId: "demo" }
      : { _tag: "Connected", connectionId: rng.pick(FORGED), targetId: null },
    prompt: rng.chance(0.7) ? "Summarise the thread." : rng.pick(HOSTILE),
    ...(route === null ? {} : { routes: route }),
  };
};

const isScheduleWithThread = (draft: ReturnType<typeof draftOf>) =>
  draft.when._tag === "Schedule" &&
  (draft.routes ?? []).some((route) => route._tag === "Thread");

const isUnroutable = (draft: ReturnType<typeof draftOf>) =>
  (draft.routes ?? []).some(
    (route) => route._tag === "Dm" || route._tag === "InApp"
  );

const createTrigger: Action = async (fuzz) => {
  const draft = draftOf(fuzz);
  const outcome = await call(fuzz, {
    method: "POST",
    path: "/v1/triggers",
    body: draft,
  });
  if (outcome.status === 201) {
    expect(
      isScheduleWithThread(draft),
      "SC-25: a schedule never stores a Thread route"
    ).toBe(false);
    expect(isUnroutable(draft), "RD-09: Dm and InApp routes never decode").toBe(
      false
    );
    const created: {
      id: string;
      name: string;
      routes: unknown[];
      when: { _tag: string };
    } = JSON.parse(outcome.text);
    expect(created.name.length).toBeGreaterThan(0);
    expect(created.name.length).toBeLessThanOrEqual(NAME_MAX);
    expect(created.name).toBe(created.name.trim());
    if (draft.when._tag === "Schedule" && draft.routes !== undefined) {
      expect(created.routes, "SC-26: schedule routes stored as sent").toEqual(
        draft.routes
      );
    }
    fuzz.saved.set(created.id, created.name);
  }
  return `create ${outcome.status}`;
};

const touchTrigger: Action = async (fuzz) => {
  const known = [...fuzz.saved.keys()];
  const forged = fuzz.rng.chance(0.6) || known.length === 0;
  const id = forged ? fuzz.rng.pick(FORGED) : fuzz.rng.pick(known);
  const path = `/v1/triggers/${encode(id)}`;
  const calls: Record<string, () => Call> = {
    update: () => ({ method: "PUT", path, body: draftOf(fuzz) }),
    toggle: () => ({
      method: "PUT",
      path: `${path}/enabled`,
      body: { enabled: fuzz.rng.pick([true, false, "yes", null]) },
    }),
    reconnect: () => ({
      method: "PUT",
      path: `${path}/agent`,
      body: { connectionId: fuzz.rng.pick(FORGED) },
    }),
    miss: () => ({
      method: "POST",
      path: `${path}/misses`,
      body: { messageId: fuzz.rng.pick(HOSTILE) },
    }),
    remove: () => ({ method: "DELETE", path }),
  };
  const op = fuzz.rng.pick(Object.keys(calls));
  const build = calls[op];
  if (build === undefined) {
    throw new Error(`no call for ${op}`);
  }
  const outcome = await call(fuzz, build());
  if (forged && id.length > 0) {
    expect(
      outcome.status,
      `AK-17: ${op} on a forged id is never forbidden`
    ).not.toBe(403);
  }
  if (!forged && op === "remove" && outcome.status < 300) {
    fuzz.saved.delete(id);
  }
  return `${op} ${forged ? "forged" : "own"} ${outcome.status}`;
};

const markOwed: Action = async (fuzz) => {
  const { rng } = fuzz;
  const conversation = rng.pick(FORGED);
  const message = rng.pick(pathSafe([...FORGED, ...HOSTILE]));
  const body = rng.pick([
    { mark: "done" },
    { mark: "snoozed" },
    { mark: "snoozed", until: "not a date" },
    { mark: "snoozed", until: new Date(0).toISOString() },
    { mark: rng.pick(HOSTILE) },
    {},
    null,
  ]);
  const claim = rng.chance(0.3);
  const outcome = await call(fuzz, {
    method: claim ? "POST" : "PATCH",
    path: `/v1/assistant/owed/${encode(conversation)}/${encode(message)}${claim ? "/claim" : ""}`,
    ...(claim ? {} : { body }),
  });
  expect(
    outcome.status,
    "OW-25: a forged ask is never 2xx"
  ).toBeGreaterThanOrEqual(400);
  expect(outcome.status, "OW-25: never forbidden with content").not.toBe(403);
  return `${claim ? "claim" : "mark"} ${outcome.status}`;
};

const readOwed: Action = async (fuzz) => {
  const cursor = fuzz.rng.pick([
    null,
    "{}",
    "not json",
    JSON.stringify({ askedAt: "x", messageId: "" }),
    JSON.stringify({
      askedAt: new Date().toISOString(),
      messageId: fuzz.rng.pick(HOSTILE),
    }),
    "y".repeat(5000),
  ]);
  const group = fuzz.rng.pick([
    null,
    "yours",
    "customers",
    fuzz.rng.pick(HOSTILE),
  ]);
  const params = new URLSearchParams();
  if (cursor !== null) {
    params.set("cursor", cursor);
  }
  if (group !== null) {
    params.set("group", group);
  }
  const outcome = await call(fuzz, {
    method: "GET",
    path: `/v1/assistant/owed?${params}`,
  });
  return `owed ${outcome.status}`;
};

const readTracking: Action = async (fuzz) => {
  const params = new URLSearchParams({
    conversationId: fuzz.rng.pick(FORGED),
  });
  const outcome = await call(fuzz, {
    method: "GET",
    path: `/v1/assistant/tracking?${params}`,
  });
  if (outcome.status === 200) {
    expect(
      JSON.parse(outcome.text),
      "tracking for a forged conversation is empty"
    ).toEqual([]);
  }
  return `tracking ${outcome.status}`;
};

const resolveShared: Action = async (fuzz) => {
  const id = fuzz.rng.pick(pathSafe([...FORGED, ...HOSTILE]));
  const outcome = await call(fuzz, {
    method: "GET",
    path: `/v1/shared/objects/${encode(id)}`,
  });
  if (outcome.status === 200) {
    const body: { state?: string } = JSON.parse(outcome.text);
    expect(
      body.state,
      "SP-15: a forged object id resolves to a card"
    ).toBeDefined();
  }
  return `shared ${outcome.status}`;
};

const sharedListEdit: Action = async (fuzz) => {
  const fileId = encode(fuzz.rng.pick(pathSafe([...FORGED, ...HOSTILE])));
  const outcome = await call(
    fuzz,
    fuzz.rng.chance(0.5)
      ? { method: "GET", path: `/v1/shared/lists/${fileId}/tasks` }
      : {
          method: "POST",
          path: `/v1/shared/lists/${fileId}/items`,
          body: { title: fuzz.rng.pick(HOSTILE) },
        }
  );
  expect(outcome.status, "a forged list is never 2xx").toBeGreaterThanOrEqual(
    400
  );
  return `list ${outcome.status}`;
};

const requestAccess: Action = async (fuzz) => {
  const outcome = await call(fuzz, {
    method: "POST",
    path: "/v1/access/requests",
    body: {
      email: fuzz.rng.pick([...HOSTILE, "a+b@bücher.example", "A@ACME.TEST "]),
      ...(fuzz.rng.chance(0.5) ? { via: fuzz.rng.pick(FORGED) } : {}),
      ...(fuzz.rng.chance(0.5) ? { from: fuzz.rng.pick(FORGED) } : {}),
    },
  });
  return `access ${outcome.status}`;
};

const pastMatches: Action = async (fuzz) => {
  const outcome = await call(fuzz, {
    method: "POST",
    path: "/v1/triggers/matches",
    body: {
      when: messageWhen(fuzz.rng),
      scope: fuzz.rng.pick(["personal", "team", ""]),
    },
  });
  return `matches ${outcome.status}`;
};

const ACTIONS: readonly (readonly [readonly [string, Action], number])[] = [
  [["create", createTrigger], 6],
  [["touch", touchTrigger], 5],
  [["mark", markOwed], 4],
  [["owed", readOwed], 2],
  [["tracking", readTracking], 1],
  [["shared", resolveShared], 3],
  [["list", sharedListEdit], 2],
  [["access", requestAccess], 1],
  [["matches", pastMatches], 1],
];

const connectionOf = async (page: Page) => {
  await page.goto("/settings/triggers");
  await ensureFakeKey(page);
  const keys: { id: string; harness: string }[] = await (
    await page.request.get("/v1/agents/connections")
  ).json();
  const key = keys.find(({ harness }) => harness === "fake");
  expect(key, "fake agent key").toBeDefined();
  return key?.id ?? "";
};

const resetTriggers = async (request: APIRequestContext) => {
  const listed = await request.get("/v1/triggers");
  if (!listed.ok()) {
    return;
  }
  const triggers: { id: string }[] = await listed.json();
  await Promise.all(
    triggers.map(({ id }) => request.delete(`/v1/triggers/${id}`))
  );
};

const expectStoredTriggersSound = async (fuzz: Fuzz) => {
  const listed = await fuzz.request.get("/v1/triggers");
  expect(listed.status(), "trigger list still decodes after the session").toBe(
    200
  );
  const triggers: {
    id: string;
    name: string;
    when: { _tag: string };
    routes: { _tag: string }[];
  }[] = await listed.json();
  for (const trigger of triggers) {
    expect(trigger.name.length).toBeGreaterThan(0);
    expect(trigger.name.length).toBeLessThanOrEqual(NAME_MAX);
    if (trigger.when._tag === "Schedule") {
      expect(trigger.routes.some((route) => route._tag === "Thread")).toBe(
        false
      );
    }
  }
  expect(
    new Set(triggers.map(({ id }) => id)),
    "every trigger the fuzz kept is listed"
  ).toEqual(new Set(fuzz.saved.keys()));
};

for (const seed of SEEDS) {
  test(`assistant and triggers API survive fuzz seed ${seed}`, async ({
    page,
  }, info) => {
    test.setTimeout(STEPS * STEP_BUDGET_MS + 60_000);
    const connectionId = await connectionOf(page);
    await resetTriggers(page.request);
    const fuzz: Fuzz = {
      connectionId,
      log: [],
      outcomes: [],
      request: page.request,
      rng: makeRng(seed),
      saved: new Map(),
    };
    try {
      for (let step = 0; step < STEPS; step += 1) {
        const [name, action] = fuzz.rng.weighted(ACTIONS);
        fuzz.log.push(`${step} ${name} ${await action(fuzz)}`);
      }
      await expectStoredTriggersSound(fuzz);
    } finally {
      writeFileSync(info.outputPath("api-fuzz.log"), fuzz.log.join("\n"));
      writeFileSync(
        info.outputPath("api-fuzz-last-calls.json"),
        JSON.stringify(
          fuzz.outcomes.slice(-4).map(({ call: entry, status }) => ({
            ...entry,
            status,
          })),
          null,
          2
        )
      );
      await resetTriggers(page.request);
    }
    const statuses = new Map<number, number>();
    for (const { status } of fuzz.outcomes) {
      statuses.set(status, (statuses.get(status) ?? 0) + 1);
    }
    writeFileSync(
      info.outputPath("api-fuzz-statuses.json"),
      JSON.stringify(Object.fromEntries(statuses))
    );
    expect(fuzz.outcomes.length).toBeGreaterThanOrEqual(STEPS);
    expect(
      fuzz.outcomes.some(({ status }) => status < 300),
      "the session reached at least one success, so it isn't all refusals"
    ).toBe(true);
  });
}

const NUL_REACHES_POSTGRES =
  "the path id reaches Postgres with a NUL byte (22021 invalid byte sequence) and surfaces as a 500";

const NUL_PATHS: readonly (Call & { readonly defect?: string })[] = [
  {
    method: "GET",
    path: "/v1/shared/objects/%00nul",
    defect: NUL_REACHES_POSTGRES,
  },
  {
    method: "GET",
    path: "/v1/shared/lists/%00nul/tasks",
    defect: NUL_REACHES_POSTGRES,
  },
  {
    method: "POST",
    path: "/v1/shared/lists/%00nul/items",
    body: { title: "nul" },
  },
  {
    method: "PUT",
    path: "/v1/triggers/trg_%00/enabled",
    body: { enabled: true },
    defect: NUL_REACHES_POSTGRES,
  },
  {
    method: "DELETE",
    path: "/v1/triggers/trg_%00",
    defect: NUL_REACHES_POSTGRES,
  },
  {
    method: "PATCH",
    path: "/v1/assistant/owed/chcv_00000000000000000000/%00nul",
    body: { mark: "done" },
    defect: NUL_REACHES_POSTGRES,
  },
  { method: "GET", path: "/v1/assistant/tracking?conversationId=%00nul" },
];

for (const { defect, ...entry } of NUL_PATHS) {
  test(`a NUL byte in ${entry.method} ${entry.path} is refused, never a 5xx`, async ({
    page,
  }) => {
    test.fail(defect !== undefined, defect);
    await page.goto("/settings/triggers");
    const fuzz: Fuzz = {
      connectionId: "",
      log: [],
      outcomes: [],
      request: page.request,
      rng: makeRng(0),
      saved: new Map(),
    };
    const outcome = await call(fuzz, entry);
    expect(outcome.status).toBeGreaterThanOrEqual(400);
  });
}

const pipelined = (
  origin: string,
  cookie: string,
  first: { readonly path: string; readonly body: string }
) =>
  new Promise<readonly string[]>((resolve) => {
    const { hostname, port } = new URL(origin);
    const head = (path: string) =>
      `GET ${path} HTTP/1.1\r\nHost: ${hostname}:${port}\r\nCookie: ${cookie}\r\n`;
    let received = "";
    const socket = connect(Number(port), hostname, () => {
      socket.write(
        `${head(first.path)}Content-Type: application/json\r\nContent-Length: ${Buffer.byteLength(first.body)}\r\n\r\n${first.body}`
      );
      setTimeout(() => socket.write(`${head("/v1/triggers")}\r\n`), 300);
    });
    socket.on("data", (chunk) => {
      received += chunk.toString();
    });
    const finish = () => {
      socket.destroy();
      resolve(
        [...received.matchAll(HTTP_STATUS)].map((match) => match[1] ?? "")
      );
    };
    socket.on("error", finish);
    setTimeout(finish, 3000);
  });

test("proxy: a GET carrying a body never breaks the next request on its connection", async ({
  page,
  baseURL,
}) => {
  test.fail(
    true,
    "apps/web/src/lib/server/proxy.ts drops GET bodies but forwards Content-Length, desyncing the upstream connection; proxy.ts is identical on main"
  );
  await page.goto("/");
  const cookie = (await page.context().cookies())
    .map(({ name, value }) => `${name}=${value}`)
    .join("; ");
  for (const body of [
    JSON.stringify({ title: "x" }),
    JSON.stringify({ title: "y".repeat(2001) }),
  ]) {
    expect(
      await pipelined(baseURL ?? "", cookie, { path: "/v1/triggers", body }),
      `two answers for ${Buffer.byteLength(body)} body bytes`
    ).toEqual(["200", "200"]);
  }
});
