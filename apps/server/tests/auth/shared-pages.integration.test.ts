import { expect } from "bun:test";
import { Rejected } from "@avazal/chat/domain/errors";
import type { TaskRow } from "@avazal/chat/domain/tasks/task-changes";
import { loadTaskRows } from "@avazal/chat/repositories/tasks/task-rows";
import { ChatSurfaces } from "@avazal/chat-sync/services/surfaces/chat-surfaces";
import { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import {
  chatEvent,
  chatFile,
  chatMember,
  chatRateBudget,
  member,
  memberDeparture,
} from "@avazal/db/schema";
import { seedOrganization } from "@avazal/db/testing/fixtures";
import { DEFAULT_WORKSPACE } from "@avazal/fakes/slack/workspace/default-workspace";
import { Authentication } from "@avazal/schema/api/authentication";
import { AvazalApi } from "@avazal/schema/api/avazal-api";
import { signUp } from "@avazal/testing/auth-session";
import { it } from "@avazal/testing/effect-test";
import { HttpApi } from "@effect/platform";
import { and, eq, like } from "drizzle-orm";
import { Effect } from "effect";
import { apiClient } from "../api-client";
import { ChatApiHarness } from "../chat/chat-read-harness";
import { json, SLACK } from "../chat/chat-write-harness";
import { authSession } from "../worker/worker-harness";
import {
  ingested,
  joinedLaunch,
  leaks,
  resolve,
  row,
  type Setup,
  sharedWorkspace,
  snapshotRows,
} from "./shared-pages-harness";
import { signedInWithSlack } from "./slack-signin-harness";

const LIST_METHOD = /^(lists|files|slackLists)\./;

const PATH_PARAM = /:[A-Za-z]+/g;

const authenticatedRoutes = () => {
  const routes: { readonly method: string; readonly path: string }[] = [];
  HttpApi.reflect(AvazalApi, {
    onGroup: () => undefined,
    onEndpoint: ({ endpoint, middleware }) => {
      if ([...middleware].some((tag) => tag.key === Authentication.key)) {
        routes.push({
          method: endpoint.method,
          path: endpoint.path.replaceAll(PATH_PARAM, "x"),
        });
      }
    },
  });
  return routes;
};

const orgRoutes = authenticatedRoutes();

const LARGE_LIST = 400;

const snapshot = (setup: Setup, rows: readonly TaskRow[]) =>
  snapshotRows(setup, setup.list, rows);

const clearItemsBudget = (setup: Setup) =>
  Effect.promise(() =>
    setup.db
      .delete(chatRateBudget)
      .where(like(chatRateBudget.bucket, "%:slackLists.items.list"))
  );

const neverSynced = (setup: Setup) =>
  Effect.zipRight(
    snapshot(setup, []),
    Effect.promise(() =>
      setup.db
        .update(chatFile)
        .set({ tasksSyncedAt: null })
        .where(
          and(
            eq(chatFile.workspaceId, setup.workspaceId),
            eq(chatFile.externalId, setup.list)
          )
        )
    )
  );

const asSlackGuest = (setup: Setup) =>
  Effect.promise(() =>
    setup.db
      .update(chatMember)
      .set({ isGuest: true })
      .where(
        and(
          eq(chatMember.workspaceId, setup.workspaceId),
          eq(chatMember.externalId, setup.teammate)
        )
      )
  );

const departed = (setup: Setup) =>
  Effect.gen(function* () {
    yield* Effect.promise(() =>
      setup.db
        .delete(member)
        .where(
          and(
            eq(member.userId, setup.mateId),
            eq(member.organizationId, setup.organizationId)
          )
        )
    );
    yield* Effect.promise(() =>
      setup.db.insert(memberDeparture).values({
        organizationId: setup.organizationId,
        userId: setup.mateId,
        departedAt: new Date(),
      })
    );
  });

const anonymous = Effect.flatMap(authSession, apiClient);

it.live(ChatApiHarness, 180_000)("shared pages", (it) => {
  it.effect(
    "SP-01 a signed-out visitor gets the sign-in card: who shared it and from where, never the title",
    () =>
      Effect.gen(function* () {
        const setup = yield* sharedWorkspace("sp01");
        const call = yield* anonymous;

        const open = yield* resolve(call, `lst_${setup.list}`);
        const closed = yield* resolve(call, `lst_${setup.secret}`);
        const item = yield* resolve(call, `tsk_${setup.list}.${setup.item}`);

        expect(open.status).toBe(200);
        expect(open.body).toMatchObject({
          state: "sign_in",
          kind: "list",
          source: { _tag: "Channel", name: "sp01-team" },
        });
        expect(typeof open.body.sharerName).toBe("string");
        expect(typeof open.body.workspaceName).toBe("string");
        expect(closed.body).toMatchObject({
          state: "sign_in",
          source: { _tag: "Private" },
        });
        expect(item.body).toMatchObject({ state: "sign_in", kind: "item" });
        expect(
          leaks(
            [open.body, closed.body, item.body],
            "Launch todo",
            "Layoff plan",
            "Fix sync retry",
            "sp01-launch"
          )
        ).toEqual([]);
      }).pipe(Effect.scoped)
  );

  it.effect(
    "SP-03 members see a public channel's list and its items, whether or not they're in the channel",
    () =>
      Effect.gen(function* () {
        const setup = yield* sharedWorkspace("sp03");

        const owner = yield* resolve(setup.call, `lst_${setup.list}`);
        const mate = yield* resolve(setup.mate, `lst_${setup.list}`);
        const item = yield* resolve(
          setup.mate,
          `tsk_${setup.list}.${setup.item}`
        );
        const missing = yield* resolve(setup.mate, `tsk_${setup.list}.Rec0NO`);

        expect(owner.body).toMatchObject({
          _tag: "List",
          title: "Launch todo",
          conversationName: "sp03-team",
          conversationId: setup.conversationOf(setup.team),
        });
        expect(mate.body).toMatchObject({
          _tag: "List",
          title: "Launch todo",
          conversationKind: "channel",
          workspaceId: setup.workspaceId,
          viewerId: setup.teammate,
        });
        expect(item.body).toMatchObject({
          _tag: "Item",
          itemId: setup.item,
          title: "Fix sync retry",
        });
        expect(missing.body).toEqual({ state: "gone" });
      }).pipe(Effect.scoped)
  );

  it.effect(
    "SP-04 and SP-09 a private channel's list is denied to members outside it, and denied again after they leave",
    () =>
      Effect.gen(function* () {
        const setup = yield* sharedWorkspace("sp09");
        const id = `lst_${setup.secret}`;

        const outside = yield* resolve(setup.mate, id);
        const membership = { channel: setup.launch, user: setup.teammate };
        yield* ingested(
          setup.workspaceId,
          "Ev0SP09JOIN",
          yield* setup.fake.join(membership)
        );
        const inside = yield* resolve(setup.mate, id);
        yield* ingested(
          setup.workspaceId,
          "Ev0SP09LEAVE",
          yield* setup.fake.leave(membership)
        );
        const left = yield* resolve(setup.mate, id);

        expect(outside.body).toMatchObject({
          state: "denied",
          source: { _tag: "Private" },
        });
        expect(typeof outside.body.sharerName).toBe("string");
        expect(outside.body.sharerSlackUrl).toBe(
          `https://slack.com/app_redirect?team=${DEFAULT_WORKSPACE.team}&channel=${SLACK.bob}`
        );
        expect(inside.body).toMatchObject({
          _tag: "List",
          title: "Layoff plan",
        });
        expect(left.body).toMatchObject({ state: "denied" });
        expect(leaks([outside.body, left.body], "Layoff plan")).toEqual([]);
      }).pipe(Effect.scoped)
  );

  it.effect(
    "SP-05, SP-06 and SP-11 anyone outside the org gets request access and never the content",
    () =>
      Effect.gen(function* () {
        const setup = yield* sharedWorkspace("sp05");
        const browser = yield* authSession;
        yield* signUp(browser, "sp05-other@elsewhere.test");
        const other = yield* apiClient(browser);
        const partner = yield* signedInWithSlack(
          "sp06partner",
          setup.teammate,
          "T0OTHER"
        );

        const fromOtherOrg = yield* resolve(other, `lst_${setup.list}`);
        const fromPartner = yield* resolve(partner.call, `lst_${setup.list}`);
        const tasks = yield* other(`/v1/shared/lists/${setup.list}/tasks`);

        expect(fromOtherOrg.body).toMatchObject({
          state: "request",
          kind: "list",
          source: { _tag: "Channel", name: "sp05-team" },
        });
        expect(fromPartner.body).toMatchObject({ state: "request" });
        expect(tasks.status).toBe(404);
        expect(
          leaks(
            [fromOtherOrg.body, fromPartner.body, tasks.body],
            "Launch todo"
          )
        ).toEqual([]);
      }).pipe(Effect.scoped)
  );

  it.effect(
    "SP-08 and SP-15 a deleted list, an unknown id and a malformed id are all gone",
    () =>
      Effect.gen(function* () {
        const setup = yield* sharedWorkspace("sp08");
        yield* Effect.promise(() =>
          setup.db
            .update(chatFile)
            .set({ deletedAt: new Date() })
            .where(
              and(
                eq(chatFile.workspaceId, setup.workspaceId),
                eq(chatFile.externalId, setup.list)
              )
            )
        );

        const ids = [
          `lst_${setup.list}`,
          "lst_F0NOPE",
          `tsk_${setup.list}`,
          `tsk_${setup.list}.`,
          "lst_",
          `lst_${setup.secret}/x`,
          "doc_x",
        ];
        const bodies = yield* Effect.forEach(ids, (id) =>
          Effect.map(resolve(setup.call, encodeURIComponent(id)), (r) => r.body)
        );

        expect(bodies).toEqual(ids.map(() => ({ state: "gone" })));
      }).pipe(Effect.scoped)
  );

  it.effect(
    "SP-17 an OpenID-only member reads the synced list without any Slack call, and an edit asks for list consent",
    () =>
      Effect.gen(function* () {
        const setup = yield* sharedWorkspace("sp17");
        const path = `/v1/shared/lists/${setup.list}`;
        const before = (yield* setup.fake.requests()).length;

        const read = yield* setup.mate(`${path}/tasks`);
        const edit = yield* setup.mate(
          `${path}/items/${setup.item}`,
          json("PATCH", {
            fieldId: "done",
            value: { _tag: "Checkbox", checked: true },
          })
        );
        const slackCalls = (yield* setup.fake.requests())
          .slice(before)
          .filter((request) => LIST_METHOD.test(request.method));

        expect(read.status).toBe(200);
        expect(read.body.title).toBe("Launch todo");
        expect(
          read.body.tasks.map(
            (task: { values: { done: unknown } }) => task.values.done
          )
        ).toEqual([{ _tag: "Checkbox", checked: false }]);
        expect(
          read.body.members.map(
            (member: { externalId: string }) => member.externalId
          )
        ).toEqual([SLACK.bob]);
        expect(edit.status).toBe(422);
        expect(edit.body).toMatchObject({
          _tag: "ChatRejected",
          reconnect: true,
          recovery: "reconnectSlack",
        });
        expect(slackCalls).toEqual([]);
      }).pipe(Effect.scoped)
  );

  it.effect(
    "SP-20 a connected member gets the synced rows when Slack is slow to read the list",
    () =>
      Effect.gen(function* () {
        const setup = yield* sharedWorkspace("sp20");
        yield* setup.fake.setLatency("3 seconds");

        const started = Date.now();
        const read = yield* setup
          .call(`/v1/shared/lists/${setup.list}/tasks`)
          .pipe(Effect.ensuring(setup.fake.setLatency(0)));
        const elapsed = Date.now() - started;

        expect(read.status).toBe(200);
        expect(read.body.tasks.map((task: { id: string }) => task.id)).toEqual([
          setup.item,
        ]);
        expect(elapsed).toBeLessThan(1500);
      }).pipe(Effect.scoped)
  );

  it.effect(
    "SP-20 a connected member gets the synced rows while Slack rate-limits the list read",
    () =>
      Effect.gen(function* () {
        const setup = yield* sharedWorkspace("sp20limited");
        yield* setup.fake.rateLimit("slackLists.items.list", "1 minute", {
          calls: 1,
        });

        const read = yield* setup
          .call(`/v1/shared/lists/${setup.list}/tasks`)
          .pipe(Effect.ensuring(clearItemsBudget(setup)));

        expect(read.status).toBe(200);
        expect(read.body.tasks.map((task: { id: string }) => task.id)).toEqual([
          setup.item,
        ]);
      }).pipe(Effect.scoped)
  );

  it.effect(
    "SP-20 a connected member waits for Slack rather than seeing an empty list that was never synced",
    () =>
      Effect.gen(function* () {
        const setup = yield* sharedWorkspace("sp20never");
        yield* neverSynced(setup);
        yield* setup.fake.setLatency("1 second");

        const read = yield* setup
          .call(`/v1/shared/lists/${setup.list}/tasks`)
          .pipe(Effect.ensuring(setup.fake.setLatency(0)));

        expect(read.status).toBe(200);
        expect(read.body.tasks.map((task: { id: string }) => task.id)).toEqual([
          setup.item,
        ]);
      }).pipe(Effect.scoped)
  );

  it.effect(
    "SP-20 a list synced as empty answers empty when Slack is slow instead of waiting",
    () =>
      Effect.gen(function* () {
        const setup = yield* sharedWorkspace("sp20empty");
        yield* snapshot(setup, []);
        yield* setup.fake.setLatency("3 seconds");

        const started = Date.now();
        const read = yield* setup
          .call(`/v1/shared/lists/${setup.list}/tasks`)
          .pipe(Effect.ensuring(setup.fake.setLatency(0)));

        expect(read.status).toBe(200);
        expect(read.body.tasks).toEqual([]);
        expect(Date.now() - started).toBeLessThan(1500);
      }).pipe(Effect.scoped)
  );

  it.effect(
    "SP-20 a large synced list is served whole from the snapshot without reading Slack's items",
    () =>
      Effect.gen(function* () {
        const setup = yield* sharedWorkspace("sp20big");
        yield* snapshot(
          setup,
          Array.from({ length: LARGE_LIST }, (_, index) =>
            row(`Rec${index}`, `Backlog item ${index + 1}`)
          )
        );
        const before = (yield* setup.fake.requests()).length;

        const read = yield* setup.call(`/v1/shared/lists/${setup.list}/tasks`);
        const itemReads = (yield* setup.fake.requests())
          .slice(before)
          .filter((request) => request.method === "slackLists.items.list");

        expect(read.status).toBe(200);
        expect(read.body.tasks).toHaveLength(LARGE_LIST);
        expect(read.body.tasks[0].id).toBe("Rec0");
        expect(itemReads).toEqual([]);
      }).pipe(Effect.scoped)
  );

  it.effect(
    "SP-02 a connected member's edit on synced rows lands on the list's own Slack column",
    () =>
      Effect.gen(function* () {
        const setup = yield* sharedWorkspace("sp02");
        const path = `/v1/shared/lists/${setup.list}`;
        yield* setup.fake.rateLimit("slackLists.items.list", "1 minute", {
          calls: 1,
        });
        const [read, edit] = yield* Effect.gen(function* () {
          const synced = yield* setup.call(`${path}/tasks`);
          const done = synced.body.fields.find(
            (field: { role: string }) => field.role === "done"
          );
          return [
            synced,
            yield* setup.call(
              `${path}/items/${setup.item}`,
              json("PATCH", {
                fieldId: done.id,
                value: { _tag: "Checkbox", checked: true },
              })
            ),
          ] as const;
        }).pipe(Effect.ensuring(clearItemsBudget(setup)));
        const done = read.body.fields.find(
          (field: { role: string }) => field.role === "done"
        );
        const stored = yield* setup.fake.surfaces.listItem(
          setup.list,
          setup.item
        );

        expect(done.id).toBe("done");
        expect(edit.status).toBe(200);
        expect(edit.body.values).toMatchObject({
          title: { _tag: "Text" },
          done: { _tag: "Checkbox", checked: true },
        });
        expect(Object.keys(edit.body.values)).not.toContain("Col1");
        expect(stored?.fields.get("Col1")).toMatchObject({ checkbox: true });
      }).pipe(Effect.scoped)
  );

  it.effect(
    "SP-02 a tick stays ticked when the next read falls back to the synced rows, and says so once",
    () =>
      Effect.gen(function* () {
        const setup = yield* sharedWorkspace("sp02kept");
        const path = `/v1/shared/lists/${setup.list}`;
        yield* setup.fake.rateLimit("slackLists.items.list", "1 minute", {
          calls: 1,
        });
        const [edit, after] = yield* Effect.gen(function* () {
          yield* setup.call(`${path}/tasks`);
          const tick = yield* setup.call(
            `${path}/items/${setup.item}`,
            json("PATCH", {
              fieldId: "done",
              value: { _tag: "Checkbox", checked: true },
            })
          );
          return [tick, yield* setup.call(`${path}/tasks`)] as const;
        }).pipe(Effect.ensuring(clearItemsBudget(setup)));
        const completed = yield* Effect.promise(() =>
          setup.db
            .select({ payload: chatEvent.payload })
            .from(chatEvent)
            .where(
              and(
                eq(chatEvent.workspaceId, setup.workspaceId),
                eq(chatEvent.type, "task.changed")
              )
            )
        );

        expect(edit.status).toBe(200);
        expect(after.status).toBe(200);
        expect(
          after.body.tasks.find(
            (task: { id: string }) => task.id === setup.item
          )?.values.done
        ).toEqual({ _tag: "Checkbox", checked: true });
        expect(completed.map(({ payload }) => payload)).toMatchObject([
          { change: "completed", itemId: setup.item, fileId: setup.list },
        ]);
      }).pipe(Effect.scoped)
  );

  for (const { when, failsAfterWrite } of [
    { when: "after", failsAfterWrite: true },
    { when: "before", failsAfterWrite: false },
  ]) {
    it.effect(
      `SP-02 a tick on Slack's own column is stored even when the list's fields can't be read ${when} the write`,
      () =>
        Effect.gen(function* () {
          const setup = yield* sharedWorkspace(`sp02${when}`);
          const surfaces = yield* ChatSurfaces;
          let wrote = false;
          const call = yield* apiClient(setup.session).pipe(
            Effect.provideService(
              ChatSurfaces,
              ChatSurfaces.of({
                ...surfaces,
                updateTask: (...args) =>
                  surfaces.updateTask(...args).pipe(
                    Effect.ensuring(
                      Effect.sync(() => {
                        wrote = true;
                      })
                    )
                  ),
                taskFields: (...args) =>
                  Effect.suspend(() =>
                    wrote === failsAfterWrite
                      ? Effect.fail(new Rejected({ reason: "rate limited" }))
                      : surfaces.taskFields(...args)
                  ),
              })
            )
          );
          const edit = yield* call(
            `/v1/shared/lists/${setup.list}/items/${setup.item}`,
            json("PATCH", {
              fieldId: "Col1",
              value: { _tag: "Checkbox", checked: true },
            })
          );
          const stored = yield* loadTaskRows(
            setup.db,
            yield* SealedTables,
            {
              organizationId: setup.organizationId,
              workspaceId: setup.workspaceId,
            },
            setup.list
          );

          expect(edit.status).toBe(200);
          expect(edit.body.values.Col1).toEqual({
            _tag: "Checkbox",
            checked: true,
          });
          expect(stored).toMatchObject([{ itemId: setup.item, done: true }]);
        }).pipe(Effect.scoped)
    );
  }

  it.effect(
    "a member with a Slack connection reads the list from Slack as themselves; a denied member's list routes 404",
    () =>
      Effect.gen(function* () {
        const setup = yield* sharedWorkspace("spown");
        const before = (yield* setup.fake.requests()).length;

        const read = yield* setup.call(`/v1/shared/lists/${setup.list}/tasks`);
        const denied = yield* setup.mate(
          `/v1/shared/lists/${setup.secret}/tasks`
        );
        const calls = (yield* setup.fake.requests()).slice(before);

        expect(read.status).toBe(200);
        expect(read.body.title).toBe("Launch todo");
        expect(
          calls.every(
            (request) =>
              request.tokenUserId === undefined ||
              request.tokenUserId === "U0SPOWNOWNER"
          )
        ).toBe(true);
        expect(denied.status).toBe(404);
        expect(leaks([denied.body], "Layoff plan")).toEqual([]);
      }).pipe(Effect.scoped)
  );

  it.effect(
    "SP-07 a Slack guest of the team, signed in but with no org, gets request access",
    () =>
      Effect.gen(function* () {
        const setup = yield* sharedWorkspace("spguest");
        yield* asSlackGuest(setup);

        const guest = yield* resolve(setup.mate, `lst_${setup.list}`);

        expect(guest.body).toMatchObject({ state: "request", kind: "list" });
        expect(leaks([guest.body], "Launch todo")).toEqual([]);
      }).pipe(Effect.scoped)
  );

  it.effect(
    "a member whose Slack seat turns guest sees only the conversations they're in, not every public channel",
    () =>
      Effect.gen(function* () {
        const setup = yield* sharedWorkspace("spseat");
        expect((yield* setup.mate("/v1/org/settings")).status).toBe(200);
        yield* asSlackGuest(setup);

        const page = yield* resolve(setup.mate, `lst_${setup.list}`);
        const tasks = yield* setup.mate(`/v1/shared/lists/${setup.list}/tasks`);

        expect(page.body).toMatchObject({ state: "denied" });
        expect(tasks.status).toBe(404);
        expect(leaks([page.body, tasks.body], "Launch todo")).toEqual([]);
      }).pipe(Effect.scoped)
  );

  it.effect(
    "a member who left the org gets request access, not the list they could see before",
    () =>
      Effect.gen(function* () {
        const setup = yield* sharedWorkspace("spgone");
        const before = yield* resolve(setup.mate, `lst_${setup.list}`);
        yield* departed(setup);

        const after = yield* resolve(setup.mate, `lst_${setup.list}`);

        expect(before.body).toMatchObject({ _tag: "List" });
        expect(after.body).toMatchObject({ state: "request" });
        expect(leaks([after.body], "Launch todo")).toEqual([]);
      }).pipe(Effect.scoped)
  );

  it.effect(
    "SP-06 a Slack Connect partner in the channel opens its list as a guest, and only the lists of channels they're in",
    () =>
      Effect.gen(function* () {
        const setup = yield* sharedWorkspace("sp06");
        const partner = yield* signedInWithSlack(
          "sp06connect",
          setup.partner,
          setup.partnerTeam
        );
        yield* joinedLaunch(setup, setup.partner);

        const inside = yield* resolve(partner.call, `lst_${setup.secret}`);
        const outside = yield* resolve(partner.call, `lst_${setup.list}`);

        expect(inside.body).toMatchObject({
          _tag: "List",
          title: "Layoff plan",
          conversationName: "sp06-launch",
          viewerId: setup.partner,
        });
        expect(outside.body).toMatchObject({ state: "request", kind: "list" });
        expect(leaks([outside.body], "Launch todo")).toEqual([]);
      }).pipe(Effect.scoped)
  );

  it.effect(
    "a roster member's Slack user id claimed under another team never takes their seat",
    () =>
      Effect.gen(function* () {
        const setup = yield* sharedWorkspace("spforge");
        const forged = yield* signedInWithSlack(
          "spforgefake",
          setup.partner,
          DEFAULT_WORKSPACE.team
        );
        const borrowed = yield* signedInWithSlack(
          "spforgeguest",
          setup.slackGuest,
          setup.partnerTeam
        );
        yield* joinedLaunch(setup, setup.partner, setup.slackGuest);

        const bodies = yield* Effect.forEach([forged, borrowed], (visitor) =>
          Effect.map(
            resolve(visitor.call, `lst_${setup.secret}`),
            (r) => r.body
          )
        );

        expect(bodies).toMatchObject([
          { state: "denied" },
          { state: "request" },
        ]);
        expect(leaks(bodies, "Layoff plan")).toEqual([]);
      }).pipe(Effect.scoped)
  );

  it.effect(
    "SP-07 a Slack guest account opens the list of a channel it's in as a guest, never a public channel it isn't in",
    () =>
      Effect.gen(function* () {
        const setup = yield* sharedWorkspace("sp07");
        const guest = yield* signedInWithSlack(
          "sp07guest",
          setup.slackGuest,
          DEFAULT_WORKSPACE.team
        );
        yield* joinedLaunch(setup, setup.slackGuest);

        const inside = yield* resolve(guest.call, `lst_${setup.secret}`);
        const outside = yield* resolve(guest.call, `lst_${setup.list}`);

        expect(inside.body).toMatchObject({
          _tag: "List",
          title: "Layoff plan",
          viewerId: setup.slackGuest,
        });
        expect(outside.body).toMatchObject({ state: "request" });
        expect(leaks([outside.body], "Launch todo")).toEqual([]);
      }).pipe(Effect.scoped)
  );

  it.effect(
    "SP-09 a guest removed from the channel gets request access on the next request",
    () =>
      Effect.gen(function* () {
        const setup = yield* sharedWorkspace("sp09guest");
        const partner = yield* signedInWithSlack(
          "sp09partner",
          setup.partner,
          setup.partnerTeam
        );
        yield* joinedLaunch(setup, setup.partner);
        const id = `lst_${setup.secret}`;

        const before = yield* resolve(partner.call, id);
        yield* ingested(
          setup.workspaceId,
          "Ev0SP09GUESTLEAVE",
          yield* setup.fake.leave({
            channel: setup.launch,
            user: setup.partner,
          })
        );
        const after = yield* resolve(partner.call, id);

        expect(before.body).toMatchObject({ _tag: "List" });
        expect(after.body).toMatchObject({ state: "request" });
        expect(leaks([after.body], "Layoff plan")).toEqual([]);
      }).pipe(Effect.scoped)
  );

  it.effect(
    "a guest who belongs to another org is still a guest here, matched only through the roster",
    () =>
      Effect.gen(function* () {
        const setup = yield* sharedWorkspace("sphome");
        const partner = yield* signedInWithSlack(
          "sphomepartner",
          setup.partner,
          setup.partnerTeam
        );
        yield* joinedLaunch(setup, setup.partner);
        const home = yield* seedOrganization("sphome_partner_org");
        yield* Effect.promise(() =>
          setup.db.insert(member).values({
            id: "member_sphome_partner",
            organizationId: home.organizationId,
            userId: partner.id,
            role: "member",
            createdAt: new Date(0),
          })
        );

        const inside = yield* resolve(partner.call, `lst_${setup.secret}`);
        const outside = yield* resolve(partner.call, `lst_${setup.list}`);

        expect(inside.body).toMatchObject({ _tag: "List" });
        expect(outside.body).toMatchObject({ state: "request" });
      }).pipe(Effect.scoped)
  );

  it.effect(
    "a guest is rejected on every org route while their channel's list stays open",
    () =>
      Effect.gen(function* () {
        const setup = yield* sharedWorkspace("sporg");
        const partner = yield* signedInWithSlack(
          "sporgpartner",
          setup.partner,
          setup.partnerTeam
        );

        yield* joinedLaunch(setup, setup.partner);
        const answers = yield* Effect.forEach(orgRoutes, (route) =>
          Effect.map(
            partner.call(route.path, {
              method: route.method,
              ...(route.method === "GET" ? {} : { body: "{}" }),
            }),
            (answer) => ({ route: `${route.method} ${route.path}`, answer })
          )
        );
        const page = yield* resolve(partner.call, `lst_${setup.secret}`);

        expect(orgRoutes.length).toBeGreaterThan(100);
        expect(
          answers
            .filter(({ answer }) => answer.status < 400)
            .map(({ route }) => route)
        ).toEqual([]);
        expect(leaks(answers, "Layoff plan", "Launch todo")).toEqual([]);
        expect(page.body).toMatchObject({ _tag: "List" });
      }).pipe(Effect.scoped)
  );
});
