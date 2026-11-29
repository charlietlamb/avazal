import { expect } from "bun:test";
import { appendChatEvents } from "@avazal/chat/repositories/chat-events";
import { ChatStore } from "@avazal/chat/repositories/chat-store";
import { DEFAULT_WORKSPACE } from "@avazal/fakes/slack/workspace/default-workspace";
import { ExternalId } from "@avazal/schema/chat/ids";
import { it } from "@avazal/testing/effect-test";
import { Effect } from "effect";
import { apiClient } from "../api-client";
import { ChatApiHarness } from "../chat/chat-read-harness";
import { json } from "../chat/chat-write-harness";
import { openStream } from "../chat/realtime/chat-stream";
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

const CONNECTED = ": connected\nretry: 3000";

const partnerOf = (setup: Setup, slug: string) =>
  Effect.gen(function* () {
    yield* (yield* ChatStore).apply(setup.workspaceId, [
      {
        _tag: "OrgUpserted",
        org: {
          externalId: ExternalId.make(setup.partnerTeam),
          name: "Mintlify",
          domain: null,
          iconUrl: null,
          isHome: false,
        },
      },
    ]);
    yield* joinedLaunch(setup, setup.partner);
    return yield* signedInWithSlack(slug, setup.partner, setup.partnerTeam);
  });

const fileChanged = (setup: Setup, fileId: string) =>
  Effect.promise(() =>
    setup.db.transaction((tx) =>
      appendChatEvents(
        tx,
        {
          organizationId: setup.organizationId,
          workspaceId: setup.workspaceId,
        },
        [{ _tag: "file.changed", fileId: ExternalId.make(fileId) }],
        new Date()
      )
    )
  );

it.live(ChatApiHarness, 180_000)("shared pages for guests", (it) => {
  it.effect(
    "a member's page says Member, with the partner team only in a Slack Connect channel, and a partner's page says Guest with their own team",
    () =>
      Effect.gen(function* () {
        const setup = yield* sharedWorkspace("sg01");
        const partner = yield* partnerOf(setup, "sg01connect");
        yield* joinedLaunch(setup, setup.teammate);

        const asMember = yield* resolve(setup.call, `lst_${setup.list}`);
        const inConnect = yield* resolve(setup.mate, `lst_${setup.secret}`);
        const asGuest = yield* resolve(partner.call, `lst_${setup.secret}`);

        expect(asMember.body).toMatchObject({
          _tag: "List",
          viewer: { _tag: "Member" },
        });
        expect(asMember.body.partnerTeamName).toBeUndefined();
        expect(inConnect.body).toMatchObject({
          _tag: "List",
          viewer: { _tag: "Member" },
          partnerTeamName: "Mintlify",
        });
        expect(asGuest.body).toMatchObject({
          _tag: "List",
          title: "Layoff plan",
          viewer: { _tag: "Guest", teamName: "Mintlify" },
          viewerId: setup.partner,
        });
        expect(asGuest.body.partnerTeamName).toBeUndefined();
      }).pipe(Effect.scoped)
  );

  it.effect(
    "a guest reads their channel's list rows from the snapshot, never another list's, and never calls Slack",
    () =>
      Effect.gen(function* () {
        const setup = yield* sharedWorkspace("sg02");
        yield* snapshotRows(setup, setup.secret, [row("I0SG02", "Cut 10%")]);
        const partner = yield* partnerOf(setup, "sg02connect");
        const before = (yield* setup.fake.requests()).length;

        const inside = yield* partner.call(
          `/v1/shared/lists/${setup.secret}/tasks`
        );
        const outside = yield* partner.call(
          `/v1/shared/lists/${setup.list}/tasks`
        );
        const slackCalls = (yield* setup.fake.requests()).slice(before);

        expect(inside.status).toBe(200);
        expect(
          inside.body.tasks.map((task: { id: string }) => task.id)
        ).toEqual(["I0SG02"]);
        expect(outside.status).toBe(404);
        expect(leaks(outside.body, "Fix sync retry", "Launch todo")).toEqual(
          []
        );
        expect(
          slackCalls.filter((call) => LIST_METHOD.test(call.method))
        ).toEqual([]);
      }).pipe(Effect.scoped)
  );

  it.effect(
    "a guest's edit asks for list consent and never writes to Slack",
    () =>
      Effect.gen(function* () {
        const setup = yield* sharedWorkspace("sg03");
        yield* snapshotRows(setup, setup.secret, [row("I0SG03", "Cut 10%")]);
        const partner = yield* partnerOf(setup, "sg03connect");
        const path = `/v1/shared/lists/${setup.secret}`;
        const before = (yield* setup.fake.requests()).length;

        const created = yield* partner.call(
          `${path}/items`,
          json("POST", {
            values: { done: { _tag: "Checkbox", checked: false } },
          })
        );
        const updated = yield* partner.call(
          `${path}/items/I0SG03`,
          json("PATCH", {
            fieldId: "done",
            value: { _tag: "Checkbox", checked: true },
          })
        );
        const slackCalls = (yield* setup.fake.requests()).slice(before);

        for (const answer of [created, updated]) {
          expect(answer.status).toBe(422);
          expect(answer.body).toMatchObject({
            _tag: "ChatRejected",
            reconnect: true,
            recovery: "reconnectSlack",
          });
        }
        expect(
          slackCalls.filter((call) => LIST_METHOD.test(call.method))
        ).toEqual([]);
      }).pipe(Effect.scoped)
  );

  it.effect(
    "SP-09 a guest's object stream sends file.changed for that list only, and ends when they leave the channel",
    () =>
      Effect.gen(function* () {
        const setup = yield* sharedWorkspace("sg04");
        const partner = yield* partnerOf(setup, "sg04connect");
        const stream = yield* openStream(
          `/v1/shared/objects/lst_${setup.secret}/events`,
          partner.browser.jar.header()
        );
        expect(stream.status).toBe(200);
        expect(stream.contentType).toBe("text/event-stream");
        expect(yield* stream.next).toBe(CONNECTED);

        yield* fileChanged(setup, setup.secret);
        expect(yield* stream.next).toBe(
          `event: file.changed\ndata: ${JSON.stringify({ fileId: setup.secret })}`
        );
        yield* fileChanged(setup, setup.list);
        yield* Effect.sleep("2 seconds");

        yield* ingested(
          setup.workspaceId,
          "Ev0SG04LEAVE",
          yield* setup.fake.leave({
            channel: setup.launch,
            user: setup.partner,
          })
        );
        expect(yield* stream.next).toBe("");
        expect(
          (yield* resolve(partner.call, `lst_${setup.secret}`)).body
        ).toMatchObject({ state: "request" });
      }).pipe(Effect.scoped)
  );

  it.effect(
    "the object stream is not found for a signed-out visitor, an outsider, a member outside the private channel and a malformed id",
    () =>
      Effect.gen(function* () {
        const setup = yield* sharedWorkspace("sg05");
        const browser = yield* authSession;
        const outsider = yield* signedInWithSlack(
          "sg05outsider",
          "U0SG05NOBODY",
          DEFAULT_WORKSPACE.team
        );
        const signedOut = yield* apiClient(browser);
        const secret = `/v1/shared/objects/lst_${setup.secret}/events`;

        const answers = yield* Effect.all([
          signedOut(secret),
          outsider.call(secret),
          setup.mate(secret),
          setup.call("/v1/shared/objects/lst_not!valid/events"),
        ]);

        expect(answers.map((answer) => answer.status)).toEqual([
          404, 404, 404, 404,
        ]);
        expect(leaks(answers, "Layoff plan")).toEqual([]);
      }).pipe(Effect.scoped)
  );
});
