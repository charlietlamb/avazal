import { sql } from "drizzle-orm";
import { Effect, Layer, Schema } from "effect";
import { LedgerDatabase } from "../../src/db/ledger-database";
import { OrganizationId, TriggerId } from "../../src/schema/ids";
import { personOf } from "../../src/schema/person-of";
import { LedgerTriggerDraft } from "../../src/schema/trigger";
import { hashedId } from "../../src/store/event-version";
import { TriggerMatcherLive } from "../../src/triggers/store/trigger-matcher-live";
import { insertTrigger } from "../../src/triggers/store/trigger-repository";
import { TriggerMatcher } from "../../src/triggers/trigger-matcher";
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

export const triggerLayer = TriggerMatcherLive.pipe(
  Layer.provideMerge(deployLayer)
);

export const OWNER_USER = "usr_charlie";
const OWNER = personOf(OWNER_USER);

const draft = (patch: object = {}) =>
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
  });

export const arm = (
  org: string,
  { since = "2026-11-01T00:00:00Z", when = {} as object, n = 1 } = {}
) =>
  Effect.flatMap(LedgerDatabase, (db) =>
    insertTrigger(db, org, {
      id: TriggerId.make(hashedId("trg", org, n)),
      ownerId: OWNER,
      draft: draft(when),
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
