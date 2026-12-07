import { sql } from "drizzle-orm";
import { Effect, Layer, Schema } from "effect";
import { LedgerDatabase } from "../../src/db/ledger-database";
import { OrganizationId, PersonId, TriggerId } from "../../src/schema/ids";
import { LedgerTriggerDraft } from "../../src/schema/trigger";
import { hashedId } from "../../src/store/event-version";
import { TriggerMatcherLive } from "../../src/triggers/store/trigger-matcher-live";
import { insertTrigger } from "../../src/triggers/store/trigger-repository";
import { TriggerMatcher } from "../../src/triggers/trigger-matcher";
import { rows } from "../support/test-store";
import { deployLayer } from "../work/deploy-support";
import { ticket, write } from "../work/work-support";

export const triggerLayer = TriggerMatcherLive.pipe(
  Layer.provideMerge(deployLayer)
);

const OWNER = PersonId.make("per_charlie");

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
