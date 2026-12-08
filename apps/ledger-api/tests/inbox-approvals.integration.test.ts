import { expect } from "bun:test";
import { PendingApprovals } from "@avazal/ledger/inbox/pending-approvals";
import { type EntityRef, entityUri } from "@avazal/ledger/schema/entity-ref";
import { it } from "@avazal/testing/effect-test";
import { Clock, Context, Effect, Layer, Ref } from "effect";
import { client, Harness, json, workspaceSession } from "./support/harness";

import { mcp } from "./support/ledger-calls";

type FixtureRow = Effect.Effect.Success<
  ReturnType<typeof PendingApprovals.Service.list>
>[number];

interface Fixture {
  readonly orgId: string;
  readonly owner: string;
  readonly rows: readonly FixtureRow[];
}

class ApprovalRows extends Context.Tag("ApprovalRows")<
  ApprovalRows,
  Ref.Ref<Fixture>
>() {}

const fixture = Layer.effect(
  PendingApprovals,
  Effect.gen(function* () {
    const fixtureRows = yield* ApprovalRows;
    return PendingApprovals.of({
      list: ({ orgId, owner, before }) =>
        Effect.map(Ref.get(fixtureRows), (fixture) =>
          fixture.orgId === orgId && fixture.owner === owner
            ? fixture.rows.filter(({ createdAt }) => createdAt <= before)
            : []
        ),
    });
  })
).pipe(
  Layer.provideMerge(
    Layer.effect(
      ApprovalRows,
      Ref.make<Fixture>({ orgId: "", owner: "", rows: [] })
    )
  )
);

it.live(Harness.pipe(Layer.provideMerge(fixture)))(
  "Workspace approval Inbox",
  (test) => {
    test.effect(
      "keeps the projection owner-session-only across list, count, details and cursors",
      () =>
        Effect.gen(function* () {
          const send = yield* client;
          const owner = yield* workspaceSession("approval-owner@test.example");
          const admin = yield* workspaceSession("approval-admin@test.example", {
            orgId: owner.orgId,
            role: "admin",
          });
          const fixtureRows = yield* ApprovalRows;
          const openUrl = "https://workspace.test/w/agents?run=arun_example";
          const blockerAt = "2026-01-01T00:00:00.000Z";
          const routineAt = "2026-01-02T00:00:00.000Z";
          yield* Ref.set(fixtureRows, {
            orgId: owner.orgId,
            owner: owner.userId,
            rows: [
              {
                id: "secret-workspace-ask-old",
                blocker: true,
                createdAt: new Date(blockerAt),
                openUrl,
              },
              {
                id: "secret-workspace-ask-new",
                blocker: false,
                createdAt: new Date(routineAt),
                openUrl,
              },
            ],
          });
          const call = (
            name: string,
            body: unknown,
            cookie?: string,
            bearer?: string
          ) =>
            send(
              `/v1/${name}`,
              json(body, bearer ? { authorization: `Bearer ${bearer}` } : {}),
              cookie
            );
          const group = { group: "needsYou", limit: 1 };
          const first = yield* call("inbox.list", group, owner.cookie);
          expect(first.status).toBe(200);
          expect(first.headers.get("cache-control")).toBe("private, no-store");
          expect(first.body.counts).toEqual({
            needsYou: 2,
            waiting: 0,
            hidden: 0,
          });
          expect(first.body.items).toHaveLength(1);
          expect(first.body.items[0]).toMatchObject({
            title: "Workspace approval",
            lastAskedAt: blockerAt,
            openUrl,
          });
          expect((yield* call("inbox.counts", {}, owner.cookie)).body).toEqual(
            first.body.counts
          );
          expect(first.body.nextCursor).toBeString();
          const ask = first.body.items[0].ask;
          const nextCreatedAt = new Date((yield* Clock.currentTimeMillis) + 1);
          yield* Ref.update(fixtureRows, (fixture) => ({
            ...fixture,
            rows: [
              ...fixture.rows,
              {
                id: "secret-workspace-later",
                blocker: false,
                createdAt: nextCreatedAt,
                openUrl,
              },
            ],
          }));
          const second = yield* call(
            "inbox.list",
            { ...group, cursor: first.body.nextCursor },
            owner.cookie
          );
          expect(second.body.items).toHaveLength(1);
          expect(second.body.items[0].ask).not.toBe(ask);
          expect(second.body.items[0].lastAskedAt).toBe(routineAt);
          expect(second.body.counts.needsYou).toBe(2);
          expect(second.body.nextCursor).toBeNull();
          const detail = yield* call("inbox.get", { ask }, owner.cookie);
          expect(detail.body).toEqual({
            item: first.body.items[0],
            thread: [],
            files: [],
          });
          expect(JSON.stringify(detail.body)).not.toContain(
            "secret-workspace-ask"
          );
          expect(
            yield* call("inbox.mark", { ask, mark: "done" }, owner.cookie)
          ).toMatchObject({ status: 404 });

          const ref: EntityRef = { kind: "ask", id: ask };
          const key = yield* call(
            "keys.create",
            { name: "approval-privacy", scopes: ["ledger:read"] },
            owner.cookie
          );
          expect(key.body.secret).toBeString();
          const toolList = (yield* mcp(send, key.body.secret, "tools/call", {
            name: "inbox_list",
            arguments: group,
          })).body.result;
          expect(toolList.isError).toBe(false);
          expect(JSON.parse(toolList.content[0].text).items).toEqual([]);
          const toolGet = (yield* mcp(send, key.body.secret, "tools/call", {
            name: "entities_get",
            arguments: { ref },
          })).body.result;
          expect(toolGet.isError).toBe(true);
          const resource = yield* mcp(send, key.body.secret, "resources/read", {
            uri: entityUri(owner.orgId, ref),
          });
          expect(resource.body.error).toBeDefined();
          for (const [cookie, bearer] of [
            [admin.cookie, undefined],
            [undefined, key.body.secret],
          ] as const) {
            const listed = yield* call("inbox.list", group, cookie, bearer);
            const counted = yield* call("inbox.counts", {}, cookie, bearer);
            expect(listed.body.items).toEqual([]);
            expect(counted.body.needsYou).toBe(0);
            expect(
              (yield* call("inbox.get", { ask }, cookie, bearer)).status
            ).toBe(404);
            expect(
              (yield* call(
                "entities.get",
                { ref: { kind: "ask", id: ask } },
                cookie,
                bearer
              )).status
            ).toBe(404);
            expect(
              (yield* call(
                "inbox.list",
                { ...group, cursor: first.body.nextCursor },
                cookie,
                bearer
              )).status
            ).toBe(400);
          }
        })
    );
  }
);
