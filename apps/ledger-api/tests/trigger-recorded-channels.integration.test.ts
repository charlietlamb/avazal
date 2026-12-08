import { expect } from "bun:test";
import { ledgerScope } from "@avazal/crypto/scopes/scope";
import { personOf } from "@avazal/ledger/schema/person-of";
import { it } from "@avazal/testing/effect-test";
import { type SQL, sql } from "drizzle-orm";
import { Effect } from "effect";
import { Admin } from "./support/auth-tables";
import { client, Harness, workspaceSession } from "./support/harness";
import { call } from "./support/ledger-calls";

const RECORDED = "triggers.recordedChannels";
const OUTGOING = "triggers.channels";

const fixture = (orgId: string, userId: string) => {
  const person = personOf(userId);
  const source = (
    id: string,
    workspace: string,
    options: { enabled?: boolean; privateTo?: string; kind?: string } = {}
  ) =>
    sql`insert into ledger.sources
      (org_id, id, name, kind, enabled, private_to, created_by, granted_at, created_at)
      values (${orgId}, ${id}, ${workspace}, ${options.kind ?? "slack"},
        ${options.enabled ?? true}, ${options.privateTo ?? null}, ${person}, now(), now())`;
  const channel = (
    sourceId: string,
    id: string,
    name: string,
    restricted = false
  ) =>
    sql`insert into ledger.slack_channels
      (org_id, source_id, channel_id, team_id, name, restricted)
      values (${orgId}, ${sourceId}, ${id}, ${`team_${sourceId}`}, ${name}, ${restricted})`;
  const target = (sourceId: string, id: string, state = "recording") =>
    sql`insert into ledger.source_targets (org_id, source_id, target, state, chosen_by, chosen_at)
      values (${orgId}, ${sourceId}, ${id}, ${state}, ${person}, now())`;
  const recording = (
    sourceId: string,
    id: string,
    name: string,
    options: { state?: string; restricted?: boolean } = {}
  ) => [
    channel(sourceId, id, name, options.restricted),
    target(sourceId, id, options.state),
  ];
  const scope = (sourceId: string, id: string, viewers: readonly string[]) =>
    sql`insert into ledger.restricted_scopes (org_id, key_scope, viewers)
      values (${orgId}, ${ledgerScope(orgId, sourceId, id)}, ${sql.param(viewers)}::text[])`;
  const personalCapture = (sourceId: string, id: string) => [
    sql`insert into ledger.slack_connections
      (org_id, source_id, slack_user_id, user_id, person_id, token, scopes, bot, connected_at, synced_at)
      values (${orgId}, ${sourceId}, 'USYNTHETIC', ${userId}, ${person}, decode('01', 'hex'), '{}', false, now(), now())`,
    sql`insert into ledger.slack_memberships (org_id, source_id, channel_id, slack_user_id)
      values (${orgId}, ${sourceId}, ${id}, 'USYNTHETIC')`,
  ];
  return { source, channel, target, recording, scope, personalCapture };
};

const seed = (...statements: readonly SQL[]) =>
  Effect.flatMap(Admin, (admin) =>
    Effect.promise(() =>
      admin.transaction(async (tx) => {
        for (const statement of statements) {
          await tx.execute(statement);
        }
      })
    )
  );

it.live(Harness, 120_000)("recorded Slack channels API", (test) => {
  test.effect(
    "returns only channels currently recorded and visible to the signed-in viewer",
    () =>
      Effect.gen(function* () {
        const send = yield* client;
        const owner = yield* workspaceSession("recording-owner@ledger.test");
        const member = yield* workspaceSession("recording-member@ledger.test", {
          orgId: owner.orgId,
          role: "member",
        });
        const outsider = yield* workspaceSession(
          "recording-outsider@ledger.test"
        );
        const { source, channel, target, recording, scope, personalCapture } =
          fixture(owner.orgId, owner.userId);
        const foreign = fixture(outsider.orgId, outsider.userId);
        yield* seed(
          source("src_primary", "Main"),
          source("src_second", "Other"),
          source("src_personal", "Personal", {
            privateTo: personOf(owner.userId),
          }),
          source("src_disabled", "Disabled Workspace", { enabled: false }),
          source("src_non_slack", "Other Provider", { kind: "generic" }),
          foreign.source("src_primary", "Unrelated"),
          ...foreign.recording("src_primary", "COPEN", "foreign-general"),
          ...recording("src_primary", "COPEN", "general"),
          ...personalCapture("src_primary", "COPEN"),
          ...recording("src_second", "CSECOND", "general"),
          ...recording("src_personal", "CPERSONAL", "personal"),
          ...recording("src_disabled", "CDISABLED", "disabled"),
          ...recording("src_non_slack", "CNONSLACK", "not-slack"),
          ...recording("src_primary", "CPAUSED", "paused", { state: "paused" }),
          ...recording("src_primary", "CREMOVED", "removed", {
            state: "removed",
          }),
          channel("src_primary", "CUNSELECTED", "unselected"),
          target("src_primary", "CNOMETADATA"),
          ...recording("src_primary", "CPRIVATE", "private", {
            restricted: true,
          }),
          scope("src_primary", "CPRIVATE", [personOf(owner.userId)]),
          ...recording("src_primary", "CCONNECT", "slack-connect", {
            restricted: true,
          }),
          scope("src_primary", "CCONNECT", [personOf(member.userId)]),
          ...recording("src_primary", "CMISSING", "missing-scope", {
            restricted: true,
          }),
          scope("src_second", "CMISSING", [personOf(owner.userId)]),
          ...recording("src_primary", "CCLOSED", "formerly-restricted"),
          scope("src_primary", "CCLOSED", [])
        );

        const shared = [
          { id: "COPEN", name: "general", workspace: "Main" },
          { id: "CSECOND", name: "general", workspace: "Other" },
        ];
        const ownerItems = [
          ...shared,
          { id: "CPERSONAL", name: "personal", workspace: "Personal" },
          { id: "CPRIVATE", name: "private", workspace: "Main" },
        ];
        const memberItems = [
          ...shared,
          { id: "CCONNECT", name: "slack-connect", workspace: "Main" },
        ];
        const outsiderItems = [
          { id: "COPEN", name: "foreign-general", workspace: "Unrelated" },
        ];
        for (const [viewer, items] of [
          [owner, ownerItems],
          [member, memberItems],
          [outsider, outsiderItems],
        ] as const) {
          const result = yield* call(send, RECORDED, {}, viewer);
          expect(result.status).toBe(200);
          expect(result.body.items).toHaveLength(items.length);
          expect(result.body.items).toEqual(expect.arrayContaining(items));
        }

        const outgoing = yield* call(send, OUTGOING, {}, owner);
        expect([outgoing.status, outgoing.body]).toEqual([200, { items: [] }]);
      })
  );

  test.effect(
    "requires a session even from a caller with a valid read key",
    () =>
      Effect.gen(function* () {
        const send = yield* client;
        const owner = yield* workspaceSession(
          "recording-key-owner@ledger.test"
        );
        const created = yield* call(
          send,
          "keys.create",
          { name: "Read only", scopes: ["ledger:read"] },
          owner
        );
        expect(created.status).toBe(200);
        const credential = { key: created.body.secret };
        const outgoing = yield* call(send, OUTGOING, {}, credential);
        expect([outgoing.status, outgoing.body]).toEqual([200, { items: [] }]);
        const key = yield* call(send, RECORDED, {}, credential);
        expect([key.status, key.body._tag]).toEqual([403, "PersonRequired"]);
        const anonymous = yield* call(send, RECORDED, {}, {});
        expect([anonymous.status, anonymous.body._tag]).toEqual([
          401,
          "KeyRequired",
        ]);
      })
  );
});
