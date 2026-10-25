import { SQL } from "bun";

const SANDBOX_TEAM = "T0CB9435L4X";
const PARITY = "C0CBU6N0XKK";
const WAIT_MS = 30_000;
const POLL_MS = 250;
const RUN = `avz-test-${Date.now().toString(36)}`;

type Json = Record<string, unknown>;

interface Sample {
  readonly event: string;
  readonly latencyMs: number | null;
}

const token = process.env.SLACK_LIVE_TOKEN ?? "";
const databaseUrl = process.env.DATABASE_URL ?? "";
if (token === "" || databaseUrl === "") {
  throw new Error("SLACK_LIVE_TOKEN and DATABASE_URL are required");
}

const db = new SQL(databaseUrl);
const readOnly = <A>(run: (tx: SQL) => Promise<A>) =>
  db.begin("read only", run);

const FORM_METHODS: ReadonlySet<string> = new Set([
  "files.getUploadURLExternal",
  "dnd.setSnooze",
  "dnd.info",
  "users.profile.get",
]);

const slack = async (method: string, params: Json): Promise<Json> => {
  const form = FORM_METHODS.has(method);
  const response = await fetch(`https://slack.com/api/${method}`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${token}`,
      "content-type": form
        ? "application/x-www-form-urlencoded"
        : "application/json; charset=utf-8",
    },
    body: form
      ? new URLSearchParams(
          Object.entries(params).map(([key, value]) => [key, String(value)])
        ).toString()
      : JSON.stringify(params),
  });
  const body: Json = await response.json();
  if (body.ok !== true) {
    throw new Error(`${method} failed: ${String(body.error)}`);
  }
  return body;
};

const isJson = (value: unknown): value is Json =>
  typeof value === "object" && value !== null;

const at = (body: unknown, path: readonly string[]): unknown =>
  path.reduce<unknown>(
    (value, key) => (isJson(value) ? value[key] : undefined),
    body
  );

const text = (body: Json, ...path: readonly string[]): string => {
  const value = at(body, path);
  return typeof value === "string" ? value : "";
};

const samples: Sample[] = [];
const cleanups: (() => Promise<unknown>)[] = [];

const waitFor = async (
  event: string,
  act: () => Promise<unknown>,
  check: (tx: SQL) => Promise<boolean>
) => {
  const started = Date.now();
  await act();
  while (Date.now() - started < WAIT_MS) {
    if (await readOnly(check)) {
      samples.push({ event, latencyMs: Date.now() - started });
      console.log(JSON.stringify(samples.at(-1)));
      return;
    }
    await Bun.sleep(POLL_MS);
  }
  samples.push({ event, latencyMs: null });
  console.log(JSON.stringify(samples.at(-1)));
};

const messageRow = (tx: SQL, ts: string) =>
  tx`select m.edited_at, m.deleted_at, m.thread_root_id, m.reply_count, m.is_broadcast, m.is_pinned, m.kind from chat_messages m join chat_conversations c on c.id = m.conversation_id where c.external_id = ${PARITY} and m.external_id = ${ts}`;

const firstRow = async (rows: Promise<Json[]>) => (await rows)[0];

const messages = async () => {
  let root = "";
  await waitFor(
    "message",
    async () => {
      root = text(
        await slack("chat.postMessage", {
          channel: PARITY,
          text: `${RUN} root`,
        }),
        "ts"
      );
      cleanups.push(() => slack("chat.delete", { channel: PARITY, ts: root }));
    },
    async (tx) => (await firstRow(messageRow(tx, root))) !== undefined
  );
  await waitFor(
    "message_changed",
    () =>
      slack("chat.update", {
        channel: PARITY,
        ts: root,
        text: `${RUN} edited`,
      }),
    async (tx) => (await firstRow(messageRow(tx, root)))?.edited_at != null
  );
  await waitFor(
    "reaction_added",
    () =>
      slack("reactions.add", {
        channel: PARITY,
        timestamp: root,
        name: "eyes",
      }),
    async (tx) =>
      (
        await tx`select 1 from chat_reactions where message_id = ${root} and emoji = 'eyes'`
      ).length > 0
  );
  await waitFor(
    "reaction_removed",
    () =>
      slack("reactions.remove", {
        channel: PARITY,
        timestamp: root,
        name: "eyes",
      }),
    async (tx) =>
      (
        await tx`select 1 from chat_reactions where message_id = ${root} and emoji = 'eyes'`
      ).length === 0
  );
  let reply = "";
  await waitFor(
    "message (thread reply)",
    async () => {
      reply = text(
        await slack("chat.postMessage", {
          channel: PARITY,
          thread_ts: root,
          text: `${RUN} reply`,
        }),
        "ts"
      );
      cleanups.push(() => slack("chat.delete", { channel: PARITY, ts: reply }));
    },
    async (tx) =>
      Number((await firstRow(messageRow(tx, root)))?.reply_count) >= 1
  );
  let broadcast = "";
  await waitFor(
    "message thread_broadcast",
    async () => {
      broadcast = text(
        await slack("chat.postMessage", {
          channel: PARITY,
          thread_ts: root,
          reply_broadcast: true,
          text: `${RUN} broadcast`,
        }),
        "ts"
      );
      cleanups.push(() =>
        slack("chat.delete", { channel: PARITY, ts: broadcast })
      );
    },
    async (tx) =>
      (await firstRow(messageRow(tx, broadcast)))?.is_broadcast === true
  );
  let me = "";
  await waitFor(
    "message me_message",
    async () => {
      me = text(
        await slack("chat.meMessage", {
          channel: PARITY,
          text: `${RUN} waves`,
        }),
        "ts"
      );
      cleanups.push(() => slack("chat.delete", { channel: PARITY, ts: me }));
    },
    async (tx) => (await firstRow(messageRow(tx, me)))?.kind === "me"
  );
  await waitFor(
    "pin_added",
    () => slack("pins.add", { channel: PARITY, timestamp: root }),
    async (tx) => (await firstRow(messageRow(tx, root)))?.is_pinned === true
  );
  await waitFor(
    "pin_removed",
    () => slack("pins.remove", { channel: PARITY, timestamp: root }),
    async (tx) => (await firstRow(messageRow(tx, root)))?.is_pinned === false
  );
  let fileId = "";
  await waitFor(
    "file_shared + message file_share",
    async () => {
      const bytes = new TextEncoder().encode(`${RUN} file\n`);
      const upload = await slack("files.getUploadURLExternal", {
        filename: `${RUN}.txt`,
        length: bytes.length,
      });
      fileId = text(upload, "file_id");
      cleanups.push(() => slack("files.delete", { file: fileId }));
      await fetch(text(upload, "upload_url"), { method: "POST", body: bytes });
      await slack("files.completeUploadExternal", {
        files: [{ id: fileId, title: RUN }],
        channel_id: PARITY,
      });
    },
    async (tx) =>
      (
        await tx`select 1 from chat_message_files where file_external_id = ${fileId}`
      ).length > 0
  );
  await waitFor(
    "file_deleted",
    () => slack("files.delete", { file: fileId }),
    async (tx) =>
      (
        await tx`select 1 from chat_files where external_id = ${fileId} and deleted_at is not null`
      ).length > 0 ||
      (
        await tx`select 1 from chat_message_files where file_external_id = ${fileId}`
      ).length === 0
  );
  for (const [event, ts] of [
    ["message_deleted (me)", me],
    ["message_deleted (broadcast)", broadcast],
    ["message_deleted (reply)", reply],
    ["message_deleted (root)", root],
  ] as const) {
    await waitFor(
      event,
      () => slack("chat.delete", { channel: PARITY, ts }),
      async (tx) => (await firstRow(messageRow(tx, ts)))?.deleted_at != null
    );
  }
};

const conversationRow = (tx: SQL, channel: string) =>
  tx`select c.is_archived, c.synced_at from chat_conversations c where c.external_id = ${channel}`;

const channels = async () => {
  let channel = "";
  await waitFor(
    "channel_created + member_joined_channel",
    async () => {
      channel = text(
        await slack("conversations.create", { name: RUN, is_private: false }),
        "channel",
        "id"
      );
      cleanups.push(() =>
        slack("conversations.archive", { channel }).catch(() => undefined)
      );
    },
    async (tx) =>
      (
        await tx`select 1 from chat_conversation_members m join chat_conversations c on c.id = m.conversation_id where c.external_id = ${channel}`
      ).length > 0
  );
  const syncedAt = async (tx: SQL) =>
    String((await firstRow(conversationRow(tx, channel)))?.synced_at);
  for (const [event, method, params] of [
    ["channel_rename", "conversations.rename", { name: `${RUN}-renamed` }],
    ["message channel_topic", "conversations.setTopic", { topic: RUN }],
    ["message channel_purpose", "conversations.setPurpose", { purpose: RUN }],
  ] as const) {
    const before = await readOnly(syncedAt);
    await waitFor(
      event,
      () => slack(method, { channel, ...params }),
      async (tx) => (await syncedAt(tx)) !== before
    );
  }
  await waitFor(
    "channel_archive",
    () => slack("conversations.archive", { channel }),
    async (tx) =>
      (await firstRow(conversationRow(tx, channel)))?.is_archived === true
  );
  await waitFor(
    "channel_unarchive",
    () => slack("conversations.unarchive", { channel }),
    async (tx) =>
      (await firstRow(conversationRow(tx, channel)))?.is_archived === false
  );
  await waitFor(
    "channel_left",
    () => slack("conversations.leave", { channel }),
    async (tx) =>
      (
        await tx`select 1 from chat_memberships m join chat_conversations c on c.id = m.conversation_id where c.external_id = ${channel} and m.left_at is null`
      ).length === 0
  );
  await slack("conversations.join", { channel });
};

const usergroups = async () => {
  let id = "";
  await waitFor(
    "subteam_created",
    async () => {
      id = text(
        await slack("usergroups.create", { name: RUN, handle: RUN }),
        "usergroup",
        "id"
      );
      cleanups.push(() =>
        slack("usergroups.disable", { usergroup: id }).catch(() => undefined)
      );
    },
    async (tx) =>
      (await tx`select 1 from chat_usergroups where external_id = ${id}`)
        .length > 0
  );
  await waitFor(
    "subteam_updated (disable)",
    () => slack("usergroups.disable", { usergroup: id }),
    async (tx) =>
      (await tx`select 1 from chat_usergroups where external_id = ${id}`)
        .length === 0
  );
};

const profile = async (self: string) => {
  const original = await slack("users.profile.get", {});
  const status = {
    status_text: text(original, "profile", "status_text"),
    status_emoji: text(original, "profile", "status_emoji"),
    status_expiration: Number(
      at(original, ["profile", "status_expiration"]) ?? 0
    ),
  };
  cleanups.push(() =>
    slack("users.profile.set", { profile: JSON.stringify(status) })
  );
  const memberSynced = async (tx: SQL) =>
    String(
      (
        await firstRow(
          tx`select synced_at from chat_members where external_id = ${self}`
        )
      )?.synced_at
    );
  const before = await readOnly(memberSynced);
  await waitFor(
    "user_status_changed / user_change",
    () =>
      slack("users.profile.set", {
        profile: JSON.stringify({
          status_text: RUN,
          status_emoji: ":test_tube:",
        }),
      }),
    async (tx) => (await memberSynced(tx)) !== before
  );
  const dnd = await slack("dnd.info", {});
  const snoozing = dnd.snooze_enabled === true;
  cleanups.push(() =>
    snoozing
      ? Promise.resolve()
      : slack("dnd.endSnooze", {}).catch(() => undefined)
  );
  if (!snoozing) {
    await waitFor(
      "dnd_updated_user (snooze)",
      () => slack("dnd.setSnooze", { num_minutes: 5 }),
      async (tx) =>
        (
          await tx`select 1 from chat_presence where member_external_id = ${self} and dnd_until is not null`
        ).length > 0
    );
    await waitFor(
      "dnd_updated_user (end)",
      () => slack("dnd.endSnooze", {}),
      async (tx) =>
        (
          await tx`select 1 from chat_presence where member_external_id = ${self} and dnd_until is not null`
        ).length === 0
    );
  }
};

const percentile = (values: readonly number[], p: number) => {
  const sorted = values.toSorted((left, right) => left - right);
  return sorted[
    Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1)
  ];
};

const who = await slack("auth.test", {});
if (text(who, "team_id") !== SANDBOX_TEAM) {
  throw new Error(`refusing to run against team ${text(who, "team_id")}`);
}
try {
  await messages();
  await channels();
  await usergroups();
  await profile(text(who, "user_id"));
} finally {
  for (const cleanup of cleanups.toReversed()) {
    await cleanup().catch((error: unknown) =>
      console.log(JSON.stringify({ cleanup: String(error) }))
    );
  }
  await db.close();
}
const latencies = samples.flatMap((sample) =>
  sample.latencyMs === null ? [] : [sample.latencyMs]
);
console.log(
  JSON.stringify({
    run: RUN,
    mirrored: latencies.length,
    missed: samples
      .filter((sample) => sample.latencyMs === null)
      .map((s) => s.event),
    p50: percentile(latencies, 50),
    p95: percentile(latencies, 95),
  })
);
