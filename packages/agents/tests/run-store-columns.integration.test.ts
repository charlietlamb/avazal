import { expect } from "bun:test";
import { Database } from "@avazal/db/client";
import { agentRun, agentRunEvent, trigger } from "@avazal/db/schema";
import type { RunEvent } from "@avazal/schema/agents/runs/events";
import type { AgentRunId } from "@avazal/schema/agents/runs/ids";
import type { TriggerId } from "@avazal/schema/ambient/triggers/trigger-id";
import type { Member } from "@avazal/schema/principal";
import { it } from "@avazal/testing/effect-test";
import { getTableColumns, type SQL, sql } from "drizzle-orm";
import type { PgTable } from "drizzle-orm/pg-core";
import { Effect, Option } from "effect";
import {
  eventColumns,
  viewColumns,
  viewOf,
} from "../src/repositories/run-rows";
import { RunStore } from "../src/repositories/run-store";
import { AgentsTestLive, tenancy } from "./support/agents-test-live";

const RUNS = 99;
const PAYLOAD = "x".repeat(4000);
const triggerOf = (owner: Member) =>
  `trig_${owner.organizationId}` as TriggerId;

const wireBytes = (
  table: PgTable,
  columns: Readonly<Record<string, unknown>>,
  owner: Member
) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(async () => {
      const [found] = await db
        .select({
          bytes: sql<string>`coalesce(sum(octet_length(row(${sql.join(
            Object.values(columns) as SQL[],
            sql`, `
          )})::text)), 0)`,
        })
        .from(table)
        .where(sql`organization_id = ${owner.organizationId}`);
      return Number(found?.bytes);
    })
  );

const seed = (owner: Member) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const store = yield* RunStore;
    yield* Effect.promise(() =>
      db.insert(trigger).values({
        id: triggerOf(owner),
        organizationId: owner.organizationId,
        ownerUserId: owner.userId,
        scope: "team",
        name: new Uint8Array(1),
        when: new Uint8Array(1),
        prompt: new Uint8Array(1),
        enabled: true,
        createdAt: new Date(0),
        updatedAt: new Date(0),
      })
    );
    const ids: AgentRunId[] = [];
    for (let index = 0; index < RUNS; index += 1) {
      const id = `arun_${owner.organizationId}_${index}` as AgentRunId;
      ids.push(id);
      yield* store.createWithin(
        {
          id,
          organizationId: owner.organizationId,
          requesterUserId: owner.userId,
          connectionId: null,
          access: "key",
          harness: "fake",
          title: `Run ${index} ${PAYLOAD.slice(0, 200)}`,
          target: { id: "demo", label: "Demo repo" },
          state: "working",
          externalId: `session_${index}`,
          externalUrl: `https://example.test/${index}`,
          source: { _tag: "Direct" },
          bound: index % 2 === 0,
          cursor: `cursor_${index}`,
        },
        {
          cause: "message",
          limit: RUNS,
          since: new Date(0),
          triggerId: triggerOf(owner),
        }
      );
      yield* store.append(
        { id, organizationId: owner.organizationId },
        [
          {
            event: { _tag: "TextDelta", partId: "p", delta: PAYLOAD },
            key: null,
          },
          {
            event: { _tag: "PullRequest", url: `https://git.test/pr/${index}` },
            key: `pr:${index}`,
          },
        ],
        Option.some(`cursor_${index}_next`)
      );
      yield* store.reply(id, { messageId: `${index}.1`, asAgent: true });
    }
    return ids;
  });

it.live(AgentsTestLive)("run store columns", (it) => {
  it.effect(
    "list, listForTriggers and events return what the full rows would",
    () =>
      Effect.gen(function* () {
        const { alice } = yield* tenancy("store-columns");
        const store = yield* RunStore;
        const ids = yield* seed(alice);
        const expected = (yield* Effect.forEach(ids, (id) =>
          Effect.map(store.row(id), (found) => viewOf(Option.getOrThrow(found)))
        )).toSorted((a, b) => a.id.localeCompare(b.id));

        const listed = yield* store.list(alice);
        const triggered = yield* store.listForTriggers(alice.organizationId, [
          triggerOf(alice),
        ]);
        expect(listed).toHaveLength(RUNS);
        expect(listed.toSorted((a, b) => a.id.localeCompare(b.id))).toEqual(
          expected
        );
        expect(triggered.toSorted((a, b) => a.id.localeCompare(b.id))).toEqual(
          expected
        );

        const [first] = ids;
        const stored = yield* store.events(
          alice.organizationId,
          first as AgentRunId,
          0
        );
        expect(stored.map(({ seq, event }) => [seq, event])).toEqual([
          [1, { _tag: "TextDelta", partId: "p", delta: PAYLOAD }],
          [2, { _tag: "PullRequest", url: "https://git.test/pr/0" }],
        ] satisfies [number, RunEvent][]);
        expect(
          yield* store.recentPullRequests(alice, first as AgentRunId)
        ).toEqual(["https://git.test/pr/0"]);
      })
  );

  it.effect("list and event reads fetch fewer bytes than whole rows", () =>
    Effect.gen(function* () {
      const { alice } = yield* tenancy("store-bytes");
      yield* seed(alice);
      const runs = [
        yield* wireBytes(agentRun, getTableColumns(agentRun), alice),
        yield* wireBytes(agentRun, viewColumns, alice),
      ] as const;
      const events = [
        yield* wireBytes(agentRunEvent, getTableColumns(agentRunEvent), alice),
        yield* wireBytes(agentRunEvent, eventColumns, alice),
      ] as const;
      expect(runs[1]).toBeLessThan(runs[0]);
      expect(events[1]).toBeLessThan(events[0]);
    })
  );
});
