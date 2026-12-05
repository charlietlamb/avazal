import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { sql } from "drizzle-orm";
import { Effect, Either, Option, Schema } from "effect";
import { LedgerDatabase } from "../../src/db/ledger-database";
import { EventsWrite } from "../../src/intake/events-write";
import { IntakeStore } from "../../src/intake/store/intake-store";
import { EventsWriteRequest } from "../../src/schema/events-write";
import { OrganizationId } from "../../src/schema/ids";
import { WipeJobs } from "../../src/sources/slack/purge/wipe-jobs";
import { SlackPurgeStore } from "../../src/sources/slack/store/slack-purge-store";
import { genericSource, nowMillis } from "../support/test-intake";
import {
  bodyOf,
  chooseChannel,
  deliver,
  deliveryRows,
  drain,
  eventRows,
  installWorkspace,
  message,
  RUN,
  slackLayer,
  slackTs,
  type Workspace,
} from "../support/test-slack";
import { execute, rows, search, timeline, work } from "../support/test-store";

const decodeRequest = Schema.decodeUnknownSync(EventsWriteRequest);

const setup = (name: string, channel: string) =>
  Effect.gen(function* () {
    const org = `org_slack_${name}_${RUN}`;
    const workspace = yield* installWorkspace(org);
    yield* chooseChannel(workspace, channel);
    return { org, workspace, at: yield* nowMillis };
  });

const post = (workspace: Workspace, at: number, event: object) =>
  deliver(workspace, event, { nowMillis: at }).pipe(Effect.zipLeft(drain));

const deleteOf = (channel: string, ts: string) => ({
  type: "message",
  subtype: "message_deleted",
  channel,
  channel_type: "channel",
  ts: `${ts}1`,
  deleted_ts: ts,
  previous_message: { ts, user: "UAUTHOR", text: "walrus secret" },
});

const wipe = Effect.flatMap(WipeJobs, (jobs) => jobs.runOnce);

const edit = (channel: string, ts: string, editedTs: string, text: string) => ({
  type: "message",
  subtype: "message_changed",
  channel,
  channel_type: "channel",
  ts: editedTs,
  message: {
    ts,
    user: "UAUTHOR",
    text,
    edited: { user: "UAUTHOR", ts: editedTs },
  },
  previous_message: { ts, user: "UAUTHOR", text: "walrus secret" },
});

const holdTargetLock = (org: string) =>
  Effect.gen(function* () {
    const db = yield* LedgerDatabase;
    let release: () => void = () => undefined;
    let locked: () => void = () => undefined;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    const ready = new Promise<void>((resolve) => {
      locked = resolve;
    });
    const done = db.transaction(async (tx) => {
      await tx.execute(
        sql`select 1 from ledger.source_targets where org_id = ${org} for update`
      );
      locked();
      await held;
    });
    yield* Effect.promise(() => ready);
    return { release, done };
  });

it.live(slackLayer)("slack erasure", (test) => {
  test.effect("cannot replay a Slack delivery awaiting a message wipe", () =>
    Effect.gen(function* () {
      const { org, workspace, at } = yield* setup("no_replay", "CREPLAY");
      const ts = slackTs(at, 1);
      yield* post(workspace, at, message("CREPLAY", ts, "walrus secret"));
      yield* post(workspace, at, deleteOf("CREPLAY", ts));
      const store = yield* IntakeStore;
      expect(
        Option.isNone(yield* store.remap(org, workspace.sourceId, undefined))
      ).toBe(true);
      expect(
        yield* rows(
          sql`select id from ledger.deliveries where org_id = ${org} and replay_of is not null`
        )
      ).toEqual([]);
    })
  );

  test.effect(
    "A delete wipes the sealed text of the post and its edits, hides it at once and appends slack.message.deleted",
    () =>
      Effect.gen(function* () {
        const { org, workspace, at } = yield* setup("delete", "CDEL");
        const ts = slackTs(at, 1);
        const editedTs = slackTs(at, 2);
        yield* post(workspace, at, message("CDEL", ts, "walrus secret"));
        yield* post(
          workspace,
          at,
          edit("CDEL", ts, editedTs, "walrus secret edited")
        );
        expect((yield* search(org, { query: "walrus" })).items.length).toBe(2);
        yield* post(workspace, at, deleteOf("CDEL", ts));
        expect((yield* search(org, { query: "walrus" })).items).toEqual([]);
        expect(
          (yield* timeline(org, {
            actor: `slack:user:${workspace.teamId}:UAUTHOR`,
            limit: 10,
          })).items.length
        ).toBe(1);
        expect((yield* Effect.flip(work(org, `slack:CDEL:${ts}`)))._tag).toBe(
          "WorkNotFound"
        );
        const pending = yield* rows<{ state: string; done_at: Date | null }>(
          sql`select state, done_at from ledger.wipe_jobs where org_id = ${org}`
        );
        expect(pending).toEqual([{ state: "pending", done_at: null }]);
        yield* wipe;
        const stored = yield* bodyOf(org, `CDEL:${ts}`);
        const edited = yield* bodyOf(org, `:edit:${editedTs}`);
        expect([stored.text, edited.text]).toEqual([undefined, undefined]);
        expect(
          (yield* deliveryRows(org)).filter((row) => row.payload !== null)
            .length
        ).toBe(0);
        expect(
          yield* rows<{ search_terms: number[] }>(
            sql`select search_terms from ledger.events where org_id = ${org} and logical_id not like '%:deleted'`
          )
        ).toEqual([{ search_terms: [] }, { search_terms: [] }]);
        expect(
          (yield* eventRows(org))
            .map((row) => row.type)
            .filter((type) => type === "slack.message.deleted")
        ).toEqual(["slack.message.deleted"]);
      })
  );

  test.effect("A tombstoned thread parent erases like a delete", () =>
    Effect.gen(function* () {
      const { org, workspace, at } = yield* setup("tombstone", "CTOMB");
      const ts = slackTs(at, 1);
      yield* post(workspace, at, message("CTOMB", ts, "walrus secret"));
      yield* post(workspace, at, {
        type: "message",
        subtype: "message_changed",
        channel: "CTOMB",
        channel_type: "channel",
        ts: slackTs(at, 2),
        message: {
          ts,
          subtype: "tombstone",
          text: "This message was deleted.",
        },
        previous_message: { ts, user: "UAUTHOR", text: "walrus secret" },
      });
      yield* wipe;
      expect((yield* search(org, { query: "walrus" })).items).toEqual([]);
      expect((yield* bodyOf(org, `CTOMB:${ts}`)).text).toBeUndefined();
      expect((yield* eventRows(org)).map((row) => row.type)).toContain(
        "slack.message.deleted"
      );
    })
  );

  test.effect(
    "A Slack retry of the post, including one whose original never arrived, is dropped after the delete",
    () =>
      Effect.gen(function* () {
        const { org, workspace, at } = yield* setup("retry", "CRET");
        const ts = slackTs(at, 1);
        yield* post(workspace, at, deleteOf("CRET", ts));
        const retry = yield* deliver(
          workspace,
          message("CRET", ts, "walrus secret"),
          {
            nowMillis: at,
            id: "EvNeverArrived",
            retry: 1,
          }
        );
        yield* drain;
        expect(retry).toEqual({ _tag: "ack", outcome: "dropped" });
        expect(yield* deliveryRows(org)).toEqual([]);
        expect((yield* search(org, { query: "walrus" })).items).toEqual([]);
      })
  );

  test.effect(
    "A queued delivery and its replay after the delete find no text, and an older generation is dropped",
    () =>
      Effect.gen(function* () {
        const { org, workspace, at } = yield* setup("queued", "CQ");
        const ts = slackTs(at, 1);
        yield* deliver(workspace, message("CQ", ts, "walrus secret"), {
          nowMillis: at,
        });
        yield* post(workspace, at, deleteOf("CQ", ts));
        yield* wipe;
        yield* drain;
        expect(
          (yield* deliveryRows(org)).map(({ state, reason }) => [state, reason])
        ).toEqual([["done", "erased"]]);
        expect((yield* eventRows(org)).map((row) => row.type)).toEqual([
          "slack.message.deleted",
        ]);

        const other = yield* setup("generation", "CGEN");
        yield* deliver(
          other.workspace,
          message("CGEN", slackTs(at, 2), "late"),
          {
            nowMillis: at,
          }
        );
        const purge = yield* SlackPurgeStore;
        yield* purge.shredChannel(other.org, other.workspace.sourceId, "CGEN");
        yield* drain;
        expect(
          (yield* deliveryRows(other.org)).map(({ reason }) => reason)
        ).toEqual(["stale_generation"]);
        expect(yield* eventRows(other.org)).toEqual([]);
      })
  );

  test.effect(
    "A live delivery that waits on an erasure's lock past its timeout answers 503, stores nothing, and is accepted on Slack's retry",
    () =>
      Effect.gen(function* () {
        const { org, workspace, at } = yield* setup("lock", "CLOCK");
        const event = message("CLOCK", slackTs(at, 1), "hello");
        const lock = yield* holdTargetLock(org);
        const blocked = yield* Effect.either(
          deliver(workspace, event, { nowMillis: at, id: "EvLock" })
        );
        lock.release();
        yield* Effect.promise(() => lock.done);
        expect(Either.isLeft(blocked) && blocked.left._tag).toBe(
          "StoreUnavailable"
        );
        expect(yield* deliveryRows(org)).toEqual([]);
        const retried = yield* deliver(workspace, event, {
          nowMillis: at,
          id: "EvLock",
          retry: 1,
        });
        expect(retried).toEqual({ _tag: "ack", outcome: "accepted" });
      })
  );

  test.effect(
    "A source with no targets, written by events.write while the whole source is erased, is wiped or dropped in either order",
    () =>
      Effect.gen(function* () {
        const org = `org_slack_nosource_${RUN}`;
        const write = yield* EventsWrite;
        const purge = yield* SlackPurgeStore;
        const request = (title: string) =>
          decodeRequest({
            events: [{ type: "note.added", subject: `note:${title}`, title }],
          });
        const first = yield* genericSource(org, { secrets: [], name: "first" });
        const second = yield* genericSource(org, {
          secrets: [],
          name: "second",
        });
        const before = yield* write.write(
          OrganizationId.make(org),
          first,
          request("walrus1")
        );
        yield* purge.eraseSource(org, first);
        const intake = yield* IntakeStore;
        expect(yield* intake.updateSource(org, first, { enabled: true })).toBe(
          false
        );
        yield* purge.eraseSource(org, first);
        const after = yield* write.write(
          OrganizationId.make(org),
          first,
          request("walrus2")
        );
        yield* wipe;
        expect([before.items[0]?._tag, after.items[0]?._tag]).toEqual([
          "created",
          "rejected",
        ]);
        expect((yield* search(org, { query: "walrus1" })).items).toEqual([]);
        const jobs = yield* rows<{ state: string }>(
          sql`select state from ledger.wipe_jobs where org_id = ${org} and source_id = ${first}`
        );
        expect(jobs).toEqual([{ state: "done" }]);

        const db = yield* LedgerDatabase;
        const writer = yield* Effect.fork(
          Effect.promise(() =>
            db.transaction(async (tx) => {
              await tx.execute(
                sql`select 1 from ledger.sources where org_id = ${org} and id = ${second} for share`
              );
              await new Promise((resolve) => setTimeout(resolve, 300));
            })
          )
        );
        yield* Effect.sleep("50 millis");
        yield* purge.eraseSource(org, second);
        yield* writer.await;
        const rejected = yield* write.write(
          OrganizationId.make(org),
          second,
          request("walrus3")
        );
        expect(rejected.items[0]?._tag).toBe("rejected");
      })
  );

  test.effect(
    "A crash after the erasure commits and before its wipe job runs hides the text, then the sweeper finishes the wipe once",
    () =>
      Effect.gen(function* () {
        const { org, workspace, at } = yield* setup("crash", "CCRASH");
        const ts = slackTs(at, 1);
        yield* post(workspace, at, message("CCRASH", ts, "walrus secret"));
        yield* post(workspace, at, deleteOf("CCRASH", ts));
        const purge = yield* SlackPurgeStore;
        const died = yield* purge.claim(100);
        expect(died.jobs.some((job) => job.org_id === org)).toBe(true);
        expect(
          (yield* purge.claim(100)).jobs.some((job) => job.org_id === org)
        ).toBe(false);
        expect((yield* search(org, { query: "walrus" })).items).toEqual([]);
        yield* execute(
          sql`update ledger.wipe_jobs set lease_until = now() - interval '1 second' where org_id = ${org}`
        );
        yield* wipe;
        const done = yield* rows<{ state: string; done_at: Date | null }>(
          sql`select state, done_at from ledger.wipe_jobs where org_id = ${org}`
        );
        expect(done[0]?.state).toBe("done");
        expect(done[0]?.done_at).not.toBeNull();
        const bodies = yield* rows<{ body: string }>(
          sql`select encode(body, 'hex') as body from ledger.events where org_id = ${org} order by seq`
        );
        yield* wipe;
        expect(
          yield* rows<{ body: string }>(
            sql`select encode(body, 'hex') as body from ledger.events where org_id = ${org} order by seq`
          )
        ).toEqual(bodies);
        expect((yield* bodyOf(org, `CCRASH:${ts}`)).text).toBeUndefined();
      })
  );
});
