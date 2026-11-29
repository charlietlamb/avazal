import { expect } from "bun:test";
import { chatAccount, chatWorkspace, member } from "@avazal/db/schema";
import type { FakeRequestLog } from "@avazal/fakes/slack/slack-fake";
import { it } from "@avazal/testing/effect-test";
import { and, eq } from "drizzle-orm";
import { Effect } from "effect";
import type { ApiCall } from "../api-client";
import { ChatApiHarness } from "../chat/chat-read-harness";
import { json, SLACK } from "../chat/chat-write-harness";
import {
  ingested,
  joinedChannel,
  leaks,
  partnerInstall,
  partnerOf,
  resolve,
  type Setup,
  sharedWorkspace,
} from "./shared-pages-harness";

const LIST_METHOD = /^(lists|files|slackLists)\./;

const listCalls = (calls: readonly FakeRequestLog[]) =>
  calls.filter((call) => LIST_METHOD.test(call.method));

const edits = (setup: Setup, call: ApiCall, fileId: string) =>
  Effect.gen(function* () {
    const path = `/v1/shared/lists/${fileId}`;
    const before = (yield* setup.fake.requests()).length;
    const created = yield* call(
      `${path}/items`,
      json("POST", { values: { done: { _tag: "Checkbox", checked: false } } })
    );
    const updated = yield* call(
      `${path}/items/${created.body?.id ?? "I0MISSING"}`,
      json("PATCH", {
        fieldId: "done",
        value: { _tag: "Checkbox", checked: true },
      })
    );
    const slackCalls = listCalls((yield* setup.fake.requests()).slice(before));
    return { created, updated, slackCalls };
  });

const expectConsent = (
  answers: readonly { status: number; body: unknown }[]
) => {
  for (const answer of answers) {
    expect(answer.status).toBe(422);
    expect(answer.body).toMatchObject({
      _tag: "ChatRejected",
      reconnect: true,
      recovery: "reconnectSlack",
    });
  }
};

it.live(ChatApiHarness, 240_000)("partner writes in Slack Connect", (it) => {
  it.effect(
    "SW-01 a partner with Avazal in their own workspace edits the Connect channel's list with their own token, never the host's or the bot's",
    () =>
      Effect.gen(function* () {
        const setup = yield* sharedWorkspace("sw01");
        yield* joinedChannel(setup, setup.team, setup.partner);
        const partner = yield* partnerInstall(setup, "sw01connect");

        const { created, updated, slackCalls } = yield* edits(
          setup,
          partner.call,
          setup.list
        );

        expect(created.status).toBe(200);
        expect(updated.status).toBe(200);
        expect(updated.body).toMatchObject({ id: created.body.id });
        expect(slackCalls.length).toBeGreaterThan(0);
        expect([
          ...new Set(slackCalls.map((call) => call.tokenUserId)),
        ]).toEqual([setup.partner]);
        expect(
          slackCalls.filter((call) =>
            [setup.memberId, SLACK.bob, undefined].includes(call.tokenUserId)
          )
        ).toEqual([]);
      }).pipe(Effect.scoped)
  );

  it.effect(
    "SW-02 a partner install for another team than the host records for them never writes, so tokens never cross workspaces",
    () =>
      Effect.gen(function* () {
        const setup = yield* sharedWorkspace("sw02");
        const partner = yield* partnerInstall(
          setup,
          "sw02connect",
          "T0SW02ELSE"
        );

        const { created, updated, slackCalls } = yield* edits(
          setup,
          partner.call,
          setup.secret
        );

        expectConsent([created, updated]);
        expect(slackCalls).toEqual([]);
      }).pipe(Effect.scoped)
  );

  it.effect(
    "SW-03 a partner's own install never reaches a list in a channel they aren't in",
    () =>
      Effect.gen(function* () {
        const setup = yield* sharedWorkspace("sw03");
        const partner = yield* partnerInstall(setup, "sw03connect");

        const { created, updated, slackCalls } = yield* edits(
          setup,
          partner.call,
          setup.list
        );

        expect(created.status).toBe(404);
        expect(updated.status).toBe(404);
        expect(slackCalls).toEqual([]);
      }).pipe(Effect.scoped)
  );

  it.effect(
    "SW-04 once the partner's Slack connection is revoked their edits ask for consent again and never reach Slack",
    () =>
      Effect.gen(function* () {
        const setup = yield* sharedWorkspace("sw04");
        const partner = yield* partnerInstall(setup, "sw04connect");
        yield* Effect.promise(() =>
          setup.db
            .update(chatAccount)
            .set({ status: "revoked" })
            .where(eq(chatAccount.id, partner.accountId))
        );

        const { created, updated, slackCalls } = yield* edits(
          setup,
          partner.call,
          setup.secret
        );

        expectConsent([created, updated]);
        expect(slackCalls).toEqual([]);
      }).pipe(Effect.scoped)
  );

  it.effect(
    "SW-05 a partner without their own install still gets the consent prompt and no Slack call",
    () =>
      Effect.gen(function* () {
        const setup = yield* sharedWorkspace("sw05");
        const partner = yield* partnerOf(setup, "sw05connect");

        const { created, updated, slackCalls } = yield* edits(
          setup,
          partner.call,
          setup.secret
        );

        expectConsent([created, updated]);
        expect(slackCalls).toEqual([]);
      }).pipe(Effect.scoped)
  );

  it.effect(
    "SW-06 a partner removed from the organization that owns their install still reads as a guest but can't write",
    () =>
      Effect.gen(function* () {
        const setup = yield* sharedWorkspace("sw06");
        yield* joinedChannel(setup, setup.team, setup.partner);
        const partner = yield* partnerInstall(setup, "sw06connect");
        const [install] = yield* Effect.promise(() =>
          setup.db
            .select({ organizationId: chatWorkspace.organizationId })
            .from(chatWorkspace)
            .where(eq(chatWorkspace.id, partner.workspaceId))
        );
        yield* Effect.promise(() =>
          setup.db
            .delete(member)
            .where(
              and(
                eq(member.userId, partner.id),
                eq(member.organizationId, install?.organizationId ?? "")
              )
            )
        );

        const page = yield* resolve(partner.call, `lst_${setup.list}`);
        const { created, updated, slackCalls } = yield* edits(
          setup,
          partner.call,
          setup.list
        );

        expect(page.body).toMatchObject({
          _tag: "List",
          viewer: { _tag: "Guest" },
        });
        expectConsent([created, updated]);
        expect(slackCalls).toEqual([]);
      }).pipe(Effect.scoped)
  );

  it.effect(
    "SW-07 a partner who leaves the host's Connect channel keeps their own copy but loses the host's list, read and write",
    () =>
      Effect.gen(function* () {
        const setup = yield* sharedWorkspace("sw07");
        yield* joinedChannel(setup, setup.team, setup.partner);
        const partner = yield* partnerInstall(setup, "sw07connect");
        yield* ingested(
          setup.workspaceId,
          "Ev0SW07LEAVE",
          yield* setup.fake.leave({ channel: setup.team, user: setup.partner })
        );

        const page = yield* resolve(partner.call, `lst_${setup.list}`);
        const tasks = yield* partner.call(
          `/v1/shared/lists/${setup.list}/tasks`
        );
        const { created, updated, slackCalls } = yield* edits(
          setup,
          partner.call,
          setup.list
        );

        expect(page.body._tag).toBeUndefined();
        expect(leaks(page.body, "Launch todo")).toEqual([]);
        expect(tasks.status).toBe(404);
        expect(leaks(tasks.body, "Fix sync retry")).toEqual([]);
        expect(created.status).toBe(404);
        expect(updated.status).toBe(404);
        expect(slackCalls).toEqual([]);
      }).pipe(Effect.scoped)
  );
});
