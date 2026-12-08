import { expect } from "bun:test";
import { PendingApprovals } from "@avazal/ledger/inbox/pending-approvals";
import { it } from "@avazal/testing/effect-test";
import { Effect, Layer, Ref } from "effect";
import { client, Harness, json, workspaceSession } from "./support/harness";

const fixture = Layer.effect(
  PendingApprovals,
  Effect.gen(function* () {
    const owners = yield* Ref.make(new Map<string, string>());
    return PendingApprovals.of({
      list: ({ orgId, owner }) =>
        Effect.gen(function* () {
          const all = yield* Ref.get(owners);
          const owns = all.get(orgId);
          if (owns === undefined) {
            yield* Ref.update(owners, (current) =>
              new Map(current).set(orgId, owner)
            );
          } else if (owns !== owner) {
            return [];
          }
          return [
            {
              id: "secret-workspace-ask-old",
              blocker: true,
              createdAt: new Date("2026-01-01T00:00:00Z"),
              openUrl: "https://workspace.test/w/agents?run=arun_example",
            },
            {
              id: "secret-workspace-ask-new",
              blocker: false,
              createdAt: new Date("2026-01-02T00:00:00Z"),
              openUrl: "https://workspace.test/w/agents?run=arun_example",
            },
          ];
        }),
    });
  })
);

it.live(Harness.pipe(Layer.provide(fixture)))(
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
          expect(first.body.counts).toEqual({
            needsYou: 2,
            waiting: 0,
            hidden: 0,
          });
          expect(first.body.items).toHaveLength(1);
          expect(first.body.items[0].title).toBe("Workspace approval");
          expect(first.body.nextCursor).toBeString();
          const ask = first.body.items[0].ask;
          const second = yield* call(
            "inbox.list",
            { ...group, cursor: first.body.nextCursor },
            owner.cookie
          );
          expect(second.body.items).toHaveLength(1);
          expect(second.body.items[0].ask).not.toBe(ask);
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

          const key = yield* call(
            "keys.create",
            { name: "approval-privacy", scopes: ["ledger:read"] },
            owner.cookie
          );
          expect(key.body.secret).toBeString();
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
