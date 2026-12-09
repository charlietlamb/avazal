import { sql } from "drizzle-orm";
import { ConfigProvider, Effect, Layer, Schema } from "effect";
import { Directory } from "../../src/api/directory";
import { LedgerDatabase } from "../../src/db/ledger-database";
import { OrganizationId, TriggerId } from "../../src/schema/ids";
import { personOf } from "../../src/schema/person-of";
import { LedgerTriggerDraft } from "../../src/schema/trigger";
import { SentLogLive } from "../../src/sent/store/sent-log-live";
import { SlackBotSenderLive } from "../../src/sources/slack/api/slack-bot-sender";
import { hashedId } from "../../src/store/event-version";
import { TriggerMatcherLive } from "../../src/triggers/store/trigger-matcher-live";
import { insertTrigger } from "../../src/triggers/store/trigger-repository";
import { TriggerMatcher } from "../../src/triggers/trigger-matcher";
import { fake, installWorkspace, uniqueId } from "../support/test-slack";
import { rows } from "../support/test-store";
import {
  deployed,
  deployLayer,
  githubOf,
  merged,
  opened,
  pull,
  settle,
  shaOf,
} from "../work/deploy-support";
import { link, ticket, write } from "../work/work-support";

export const triggerEventConfig = (enabled?: boolean) =>
  Layer.setConfigProvider(
    ConfigProvider.fromMap(
      new Map(
        enabled === undefined
          ? []
          : [["LEDGER_EVENT_TRIGGERS", String(enabled)]]
      )
    )
  );

export const makeTriggerLayer = (enabled?: boolean) =>
  TriggerMatcherLive.pipe(
    Layer.provide(triggerEventConfig(enabled)),
    Layer.provideMerge(deployLayer)
  );

export const triggerLayer = makeTriggerLayer();

export const OWNER_USER = "usr_charlie";
const OWNER = personOf(OWNER_USER);

export interface BotChannel {
  readonly id: string;
  readonly name: string;
}

export const OWNER_EMAIL = "charlie@acme.test";

const OwnerDirectory = Layer.succeed(
  Directory,
  Directory.of({
    role: () => Effect.succeedNone,
    members: () =>
      Effect.succeed({
        items: [
          {
            personId: OWNER,
            name: "Charlie",
            email: OWNER_EMAIL,
            role: "owner",
          },
        ],
      }),
    settings: () => Effect.die("unused"),
    apps: () => Effect.die("unused"),
  })
);

export const senderLayer = SlackBotSenderLive.pipe(
  Layer.provide(SentLogLive),
  Layer.provide(OwnerDirectory)
);

export const botIn = (org: string, ...names: readonly string[]) =>
  Effect.gen(function* () {
    const bot = uniqueId("UBOT");
    yield* installWorkspace(org, { teamId: uniqueId("T"), bot });
    const channels = names.map(
      (name): BotChannel => ({ id: uniqueId("C"), name })
    );
    for (const { id, name } of channels) {
      fake.channels.set(id, {
        id,
        name,
        isPrivate: false,
        members: [bot],
        topic: "",
      });
    }
    return channels;
  }).pipe(Effect.orDie);

export const botLeaves = ({ id }: BotChannel) =>
  Effect.sync(() => fake.channels.get(id)?.members.splice(0));

export const withoutJoin = <A, E, R>(effect: Effect.Effect<A, E, R>) =>
  Effect.acquireUseRelease(
    Effect.sync(() =>
      fake.handlers.set("conversations.join", () => ({
        body: { ok: false, error: "missing_scope" },
      }))
    ),
    () => effect,
    () => Effect.sync(() => fake.handlers.delete("conversations.join"))
  );

export const mentioning = (channels: readonly BotChannel[]) => {
  const prompt = `Tell ${channels.map(({ name }) => `#${name}`).join(" and ")} it's live.`;
  return {
    prompt,
    refs: channels.map(({ id, name }) => {
      const start = prompt.indexOf(`#${name}`);
      return {
        kind: "channel" as const,
        id,
        label: name,
        start,
        end: start + name.length + 1,
      };
    }),
  };
};

const draft = (patch: object = {}, note: object = {}) =>
  Schema.decodeUnknownSync(LedgerTriggerDraft)({
    name: "Customer issue shipped",
    scope: "personal",
    when: {
      sources: [
        {
          _tag: "Github",
          deployments: { _tag: "Only", values: ["production"] },
          chain: {
            linearLabels: { _tag: "Only", values: ["customer issue"] },
          },
          repositories: { _tag: "Any" },
          branches: { _tag: "Any" },
          ...patch,
        },
      ],
    },
    prompt: "Update the customer it's fixed.",
    routes: [{ _tag: "Me" }],
    ...note,
  });

export const arm = (
  org: string,
  {
    since = "2026-11-01T00:00:00Z",
    when = {} as object,
    n = 1,
    note = {} as object,
  } = {}
) =>
  Effect.flatMap(LedgerDatabase, (db) =>
    insertTrigger(db, org, {
      id: TriggerId.make(hashedId("trg", org, n)),
      ownerId: OWNER,
      draft: draft(when, note),
      enabled: true,
      now: new Date(since),
    })
  ).pipe(Effect.orDie);

export const match = (org: string) =>
  Effect.flatMap(TriggerMatcher, (matcher) =>
    matcher.match(OrganizationId.make(org))
  ).pipe(Effect.orDie);

export const fired = (org: string) =>
  rows<{ work_id: string; cause: string; state: string }>(
    sql`select work_id, cause, state from ledger.fires where org_id = ${org} order by created_at, id`
  );

export const labelled = (
  org: string,
  n: number,
  labels: string[],
  at: string
) =>
  write(
    org,
    ticket(n),
    "linear.issue.labeled",
    { key: `ENG-${n}`, state: "In Progress", stateType: "started", labels },
    undefined,
    { at }
  );

export const BEFORE = "2026-11-30T10:00:00Z";
export const AFTER = "2026-12-02T10:00:00Z";
export const CUSTOMER = ["Customer Issue", "bug"];

export const merge = (org: string, labels = CUSTOMER) =>
  Effect.gen(function* () {
    const github = yield* githubOf(org);
    yield* github("pull_request", opened(1));
    yield* labelled(org, 1, labels, BEFORE);
    yield* link(org, pull(1), ticket(1));
    yield* github("pull_request", merged(1, shaOf(1)));
    return github;
  });

export const shipped = (
  org: string,
  environment = "Production",
  labels = CUSTOMER
) =>
  Effect.gen(function* () {
    const github = yield* merge(org, labels);
    yield* github(
      "deployment_status",
      deployed(7, shaOf(1), "success", environment)
    );
    yield* settle(org);
    return github;
  });
