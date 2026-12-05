import { expect } from "bun:test";
import {
  type KeyScope,
  ledgerChannelScope,
  ledgerScope,
} from "@avazal/crypto/scopes/scope";
import { Cipher } from "@avazal/crypto/sealing/cipher";
import { it } from "@avazal/testing/effect-test";
import { sql } from "drizzle-orm";
import { Deferred, Effect, Fiber, Option, Schema } from "effect";
import {
  openPayload,
  sealPayload,
} from "../../src/intake/store/delivery-payload";
import { StoredSlackJson } from "../../src/sources/slack/events/stored-slack";
import { WipeJobs } from "../../src/sources/slack/purge/wipe-jobs";
import { SlackPurgeStore } from "../../src/sources/slack/store/slack-purge-store";
import { SlackTargetsStore } from "../../src/sources/slack/store/slack-targets-store";
import { textArray } from "../../src/store/pg-array";
import { nowMillis } from "../support/test-intake";
import {
  chooseChannel,
  deliver,
  drain,
  installWorkspace,
  message,
  RUN,
  slackLayer,
  slackTs,
  type Workspace,
} from "../support/test-slack";
import { execute, rows, search } from "../support/test-store";

const CHANNEL = "CSHARED";
const wipe = Effect.flatMap(WipeJobs, (jobs) => jobs.runOnce);
const encode = Schema.encodeSync(StoredSlackJson);
const decode = Schema.decodeUnknownSync(StoredSlackJson);

const setup = (name: string) =>
  Effect.gen(function* () {
    const org = `org_wipe_${name}_${RUN}`;
    const workspace = yield* installWorkspace(org);
    yield* chooseChannel(workspace, CHANNEL);
    return { org, workspace, at: yield* nowMillis };
  });

const storePage = (
  workspace: Workspace,
  id: string,
  keyScope: KeyScope,
  timestamps: readonly string[]
) =>
  Effect.gen(function* () {
    const payload = yield* sealPayload(keyScope, workspace.orgId, id, {
      headers: {},
      body: encode({
        kind: "page",
        channel: {
          id: CHANNEL,
          teamId: workspace.teamId,
          name: "test",
          topic: "",
        },
        messages: timestamps.map((ts) => ({ ts, text: `message ${ts}` })),
      }),
    });
    yield* execute(sql`insert into ledger.deliveries
      (org_id, id, source_id, key_scope, payload, message_keys, received_at, state)
      values (${workspace.orgId}, ${id}, ${workspace.sourceId}, ${keyScope}, ${payload},
        ${textArray(timestamps.map((ts) => `${CHANNEL}:${ts}`))}, now(), 'done')`);
    return payload;
  });

const deliveryContents = (orgId: string) =>
  rows<{ id: string; payload: Uint8Array | null; message_keys: string[] }>(
    sql`select id, payload, message_keys from ledger.deliveries
      where org_id = ${orgId} order by id`
  );

it.live(slackLayer)("Slack wipe jobs", (test) => {
  test.effect(
    "identical Slack message keys have independent source tombstones and wipe leases",
    () =>
      Effect.gen(function* () {
        const { org, workspace } = yield* setup("collision");
        const other = yield* installWorkspace(org);
        yield* chooseChannel(other, CHANNEL);
        const ts = "1000000000.000001";
        const key = `${CHANNEL}:${ts}`;
        yield* storePage(
          workspace,
          "first",
          ledgerScope(org, workspace.sourceId, CHANNEL),
          [ts]
        );
        yield* storePage(
          other,
          "second",
          ledgerScope(org, other.sourceId, CHANNEL),
          [ts]
        );
        const purge = yield* SlackPurgeStore;
        yield* purge.eraseMessage(org, workspace.sourceId, CHANNEL, key);
        yield* wipe;
        const afterFirst = yield* deliveryContents(org);
        expect(afterFirst.map(({ payload }) => payload === null)).toEqual([
          true,
          false,
        ]);
        yield* purge.eraseMessage(org, other.sourceId, CHANNEL, key);
        yield* wipe;
        const afterSecond = yield* deliveryContents(org);
        expect(afterSecond.map(({ payload }) => payload === null)).toEqual([
          true,
          true,
        ]);
        const jobs = yield* rows<{ source_id: string; state: string }>(
          sql`select source_id, state from ledger.wipe_jobs where org_id = ${org}`
        );
        expect(new Map(jobs.map((job) => [job.source_id, job.state]))).toEqual(
          new Map([
            [workspace.sourceId, "done"],
            [other.sourceId, "done"],
          ])
        );
      })
  );

  test.effect(
    "message erasure preserves neighboring messages in copied replay payloads",
    () =>
      Effect.gen(function* () {
        const { org, workspace } = yield* setup("replay");
        const ts = "1000000000.000001";
        const kept = "1000000000.000002";
        const scope = ledgerChannelScope(org, workspace.sourceId, CHANNEL, 1);
        yield* storePage(workspace, "original", scope, [ts, kept]);
        yield* execute(sql`insert into ledger.deliveries
        (org_id, id, source_id, replay_of, key_scope, payload, message_keys, received_at, state)
        select org_id, 'replay', source_id, id, key_scope, payload, message_keys, received_at, state
        from ledger.deliveries where org_id = ${org} and id = 'original'`);
        const purge = yield* SlackPurgeStore;
        yield* purge.eraseMessage(
          org,
          workspace.sourceId,
          CHANNEL,
          `${CHANNEL}:${ts}`
        );
        yield* wipe;
        const contents = yield* deliveryContents(org);
        expect(
          contents.map(({ id, message_keys }) => [id, message_keys])
        ).toEqual([
          ["original", [`${CHANNEL}:${kept}`]],
          ["replay", [`${CHANNEL}:${kept}`]],
        ]);
        for (const { payload } of contents) {
          if (!payload) {
            return yield* Effect.dieMessage("Expected a rewritten payload");
          }
          const opened = Option.getOrThrow(
            yield* openPayload(org, "original", payload)
          );
          expect(decode(opened.body)).toMatchObject({
            messages: [{ ts: kept, text: `message ${kept}` }],
          });
        }
      })
  );

  test.effect(
    "a delayed channel shred wipes every older scope but leaves the reselected channel usable",
    () =>
      Effect.gen(function* () {
        const { org, workspace, at } = yield* setup("delayed");
        const scope = (generation: number) =>
          ledgerChannelScope(org, workspace.sourceId, CHANNEL, generation);
        const legacyScope = ledgerScope(org, workspace.sourceId, CHANNEL);
        const ts = slackTs(at, 1);
        const legacy = yield* storePage(workspace, "legacy", legacyScope, [ts]);
        const oldest = yield* storePage(workspace, "oldest", scope(1), [ts]);
        const targets = yield* SlackTargetsStore;
        const choose = targets.choose(org, workspace.sourceId, CHANNEL, {
          chosenBy: "usr_admin",
          backfillDays: 0,
          name: "test",
          teamId: workspace.teamId,
          topic: "",
        });
        yield* targets.deselect(org, workspace.sourceId, CHANNEL);
        const before = yield* choose;
        expect(before).toBe(3);
        yield* deliver(
          workspace,
          message(CHANNEL, slackTs(at, 2), "old zebra"),
          { nowMillis: at }
        );
        yield* drain;
        expect((yield* search(org, { query: "zebra" })).items).toHaveLength(1);
        const purge = yield* SlackPurgeStore;
        yield* purge.shredChannel(org, workspace.sourceId, CHANNEL);
        expect((yield* search(org, { query: "zebra" })).items).toEqual([]);
        expect(yield* choose).toBe(5);
        yield* deliver(
          workspace,
          message(CHANNEL, slackTs(at, 3), "new walrus"),
          { nowMillis: at }
        );
        yield* drain;
        yield* wipe;
        expect(Option.isNone(yield* openPayload(org, "legacy", legacy))).toBe(
          true
        );
        expect(Option.isNone(yield* openPayload(org, "oldest", oldest))).toBe(
          true
        );
        expect((yield* search(org, { query: "zebra" })).items).toEqual([]);
        expect((yield* search(org, { query: "walrus" })).items).toHaveLength(1);
        const deliveries = yield* rows<{
          key_scope: string;
          payload: Uint8Array | null;
        }>(
          sql`select key_scope, payload from ledger.deliveries where org_id = ${org} and generation is not null order by generation`
        );
        expect(
          deliveries.map(({ key_scope, payload }) => [
            key_scope,
            payload !== null,
          ])
        ).toEqual([
          [scope(3), false],
          [scope(5), true],
        ]);
      })
  );

  test.effect(
    "a stale page rewrite retries without restoring a message deleted by the other wipe",
    () =>
      Effect.gen(function* () {
        const { org, workspace } = yield* setup("page");
        const timestamps = ["1.000001", "1.000002", "1.000003"];
        const id = "shared-page";
        yield* storePage(
          workspace,
          id,
          ledgerScope(org, workspace.sourceId, CHANNEL),
          timestamps
        );
        const purge = yield* SlackPurgeStore;
        const erase = (ts: string) =>
          purge.eraseMessage(
            org,
            workspace.sourceId,
            CHANNEL,
            `${CHANNEL}:${ts}`
          );
        yield* erase("1.000001");
        const claim = yield* purge.claim(100);
        const first = claim.jobs.find((job) => job.org_id === org);
        if (first === undefined) {
          return yield* Effect.dieMessage("Expected a claimed wipe");
        }
        const ready = yield* Deferred.make<void>();
        const resume = yield* Deferred.make<void>();
        const cipher = yield* Cipher;
        const slow = yield* Effect.fork(
          purge.rewriteDelivery(first, id, (delivery) =>
            Effect.gen(function* () {
              yield* Deferred.succeed(ready, undefined);
              yield* Deferred.await(resume);
              if (delivery.payload === null) {
                return null;
              }
              const opened = Option.getOrThrow(
                yield* openPayload(org, id, delivery.payload)
              );
              const page = decode(opened.body);
              return page.kind === "page"
                ? yield* sealPayload(
                    ledgerScope(org, workspace.sourceId, CHANNEL),
                    org,
                    id,
                    {
                      ...opened,
                      body: encode({
                        ...page,
                        messages: page.messages.filter(
                          (item) =>
                            Schema.decodeUnknownSync(
                              Schema.Struct({ ts: Schema.String })
                            )(item).ts !== "1.000001"
                        ),
                      }),
                    }
                  )
                : null;
            }).pipe(Effect.provideService(Cipher, cipher))
          )
        );
        yield* Deferred.await(ready);
        yield* erase("1.000002");
        yield* wipe;
        yield* Deferred.succeed(resume, undefined);
        yield* Fiber.join(slow);
        yield* purge.finish(first, claim.token);
        const [row] = yield* deliveryContents(org);
        expect(row?.message_keys).toEqual([`${CHANNEL}:1.000003`]);
        if (!row?.payload) {
          return yield* Effect.dieMessage("Expected the remaining message");
        }
        const kept = Option.getOrThrow(
          yield* openPayload(org, id, row.payload)
        );
        expect(decode(kept.body)).toMatchObject({
          messages: [{ ts: "1.000003", text: "message 1.000003" }],
        });
      })
  );
});
