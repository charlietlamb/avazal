import { expect } from "bun:test";
import type {
  AmbientJob,
  RefreshHome,
  UnfurlLinks,
} from "@avazal/ambient/domain/jobs";
import { LabelStore } from "@avazal/ambient/repositories/label-store";
import { AssistantHome } from "@avazal/ambient/services/assistant/assistant-home";
import { NoticeDelivery } from "@avazal/ambient/services/notices/deliver-notice";
import { ChatIngest } from "@avazal/chat-sync/services/ingest/ingest";
import { Database } from "@avazal/db/client";
import { ambientReceipt, chatAccount, member } from "@avazal/db/schema";
import { SlackFake } from "@avazal/fakes/slack/slack-fake";
import { Probability } from "@avazal/schema/ai/probability";
import { AssistantIntent } from "@avazal/schema/assistant/intent";
import {
  DEFAULT_NOTICE_SETTINGS,
  NoticeKind,
  noticeSettingsWith,
} from "@avazal/schema/chat/notices/notice-settings";
import { Member, UserId } from "@avazal/schema/principal";
import { SLACK_PROVIDER_ID } from "@avazal/slack/transport/wire";
import { it } from "@avazal/testing/effect-test";
import { and, eq } from "drizzle-orm";
import { Effect, Schema } from "effect";
import { LinkUnfurls } from "../../src/assistant/link-unfurls";
import {
  AssistantCalls,
  AssistantCallsLive,
} from "../../src/assistant/run-assistant-call";
import { ChatApiHarness } from "../chat/chat-read-harness";
import { connectSlack, json, SLACK } from "../chat/chat-write-harness";
import { linkSlackConnect, queuedJobs } from "./assistant-harness";

const WELCOME = "Avazal is set up in";
const OPENS = [1, 2, 3, 4, 5] as const;

const installed = (slug: string) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const connection = yield* connectSlack(slug);
    yield* linkSlackConnect(connection.session);
    yield* queuedJobs;
    const [account] = yield* Effect.promise(() =>
      db
        .select({ userId: chatAccount.userId })
        .from(chatAccount)
        .where(
          and(
            eq(chatAccount.workspaceId, connection.workspaceId),
            eq(chatAccount.memberExternalId, connection.memberId)
          )
        )
    );
    if (account === undefined) {
      return yield* Effect.dieMessage(`${slug} has no chat account`);
    }
    return { ...connection, slug, userId: UserId.make(account.userId) };
  });

type Installed = Effect.Effect.Success<ReturnType<typeof installed>>;

const homeJobs = (jobs: readonly AmbientJob[], userId: string) =>
  jobs.filter(
    (job): job is RefreshHome =>
      job._tag === "RefreshHome" && job.userId === userId
  );

const openHome = (account: Installed) =>
  Effect.gen(function* () {
    const fake = yield* SlackFake;
    const ingest = yield* ChatIngest;
    const { envelope } = yield* fake.pushEvent({
      type: "app_home_opened",
      user: account.memberId,
      tab: "home",
      event_ts: "1700000000.000300",
    });
    yield* ingest.receive(
      SLACK_PROVIDER_ID,
      { headers: {}, rawBody: JSON.stringify(envelope) },
      { trusted: true }
    );
    const jobs = homeJobs(yield* queuedJobs, account.userId);
    expect(jobs).toHaveLength(1);
    expect(jobs[0]?.opened).toBe(account.workspaceId);
    return jobs[0] as RefreshHome;
  });

const refresh = (job: RefreshHome) =>
  Effect.flatMap(AssistantHome, (home) => home.refresh(job));

const deliverAll = Effect.gen(function* () {
  const delivery = yield* NoticeDelivery;
  const jobs = yield* queuedJobs;
  yield* Effect.forEach(
    jobs.flatMap((job) => (job._tag === "DeliverNotice" ? [job] : [])),
    delivery.deliver,
    { discard: true }
  );
  return jobs;
});

const homeText = (account: Installed) =>
  Effect.flatMap(SlackFake, (fake) =>
    Effect.map(fake.views.home(account.memberId), (view) =>
      view === undefined ? undefined : JSON.stringify(view)
    )
  );

const publishes = (account: Installed) =>
  Effect.flatMap(SlackFake, (fake) =>
    Effect.map(
      fake.requests(),
      (requests) =>
        requests.filter(
          ({ method, params }) =>
            method === "views.publish" &&
            JSON.stringify(params).includes(account.memberId)
        ).length
    )
  );

const welcomes = (account: Installed) =>
  Effect.flatMap(SlackFake, (fake) =>
    Effect.map(
      fake.requests(),
      (requests) =>
        requests.filter(
          ({ method, params }) =>
            method === "chat.postMessage" &&
            JSON.stringify(params).includes(`Hi ${account.slug}, ${WELCOME}`)
        ).length
    )
  );

const welcomeReceipts = (account: Installed) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(() =>
      db
        .select({ id: ambientReceipt.id })
        .from(ambientReceipt)
        .where(eq(ambientReceipt.stepKey, `welcome:${account.userId}`))
    )
  );

const unfurlPaste = (account: Installed, url: string) =>
  Effect.gen(function* () {
    const fake = yield* SlackFake;
    const ingest = yield* ChatIngest;
    const { envelope } = yield* fake.pushEvent({
      type: "link_shared",
      user: account.memberId,
      channel: SLACK.general,
      message_ts: "1700000000.000400",
      unfurl_id: `Uf0${account.slug}`,
      source: "conversations_history",
      links: [{ domain: "avazal.com", url }],
    });
    yield* ingest.receive(
      SLACK_PROVIDER_ID,
      { headers: {}, rawBody: JSON.stringify(envelope) },
      { trusted: true }
    );
    const unfurls = yield* LinkUnfurls;
    yield* Effect.forEach(
      (yield* queuedJobs).filter(
        (job): job is UnfurlLinks =>
          job._tag === "UnfurlLinks" && job.workspaceId === account.workspaceId
      ),
      unfurls.unfurl,
      { discard: true }
    );
    const calls = (yield* fake.views.unfurls()).filter(
      (call) => call.unfurlId === `Uf0${account.slug}`
    );
    expect(calls).toHaveLength(1);
    return (calls[0]?.unfurls ?? {}) as Readonly<Record<string, unknown>>;
  });

const ALL_DMS_OFF = NoticeKind.literals.reduce(
  (settings, kind) => noticeSettingsWith(settings, kind, "slackDm", false),
  DEFAULT_NOTICE_SETTINGS
);

it.live(ChatApiHarness, 180_000)("App Home on the Slack fake", (it) => {
  it.effect(
    "E-01: Home renders, sets home_opened_at, the welcome DMs once across two opens, and a pasted link unfurls",
    () =>
      Effect.gen(function* () {
        const db = yield* Database;
        const ivy = yield* installed("home-ivy");
        yield* refresh(yield* openHome(ivy));
        yield* deliverAll;

        const home = yield* homeText(ivy);
        expect(home).toContain("New asks show up here as they arrive.");
        expect(home).toContain("setup-steps");
        const [opened] = yield* Effect.promise(() =>
          db
            .select({ at: chatAccount.homeOpenedAt })
            .from(chatAccount)
            .where(eq(chatAccount.memberExternalId, ivy.memberId))
        );
        expect(opened?.at).toBeInstanceOf(Date);
        expect(yield* welcomes(ivy)).toBe(1);

        yield* refresh(yield* openHome(ivy));
        yield* deliverAll;
        expect(yield* welcomes(ivy)).toBe(1);

        const link = "https://avazal.com/o/lst_F0HOMEUNFURL";
        const cards = yield* unfurlPaste(ivy, link);
        expect(Object.keys(cards)).toEqual([link]);
        expect(JSON.stringify(cards[link])).toContain("Shared from Avazal");
      }).pipe(Effect.scoped)
  );

  it.effect(
    "NT-12: the welcome skips NoticeSettings, and a second Home open sends nothing",
    () =>
      Effect.gen(function* () {
        const jo = yield* installed("home-jo");
        yield* jo.call(
          "/v1/chat/preferences",
          json("PUT", { notices: ALL_DMS_OFF })
        );
        expect(homeJobs(yield* queuedJobs, jo.userId)).toHaveLength(1);

        yield* refresh(yield* openHome(jo));
        yield* deliverAll;
        yield* refresh(yield* openHome(jo));
        yield* deliverAll;

        expect(yield* welcomes(jo)).toBe(1);
        expect(yield* welcomeReceipts(jo)).toHaveLength(1);
      }).pipe(Effect.scoped)
  );

  it.effect(
    "SR-04: five app_home_opened refreshes at once send one welcome",
    () =>
      Effect.gen(function* () {
        const kai = yield* installed("home-kai");
        const job = yield* openHome(kai);
        yield* Effect.all(
          OPENS.map(() => refresh(job)),
          {
            concurrency: "unbounded",
          }
        );
        yield* deliverAll;

        expect(yield* welcomes(kai)).toBe(1);
        expect(yield* welcomeReceipts(kai)).toHaveLength(1);
      }).pipe(Effect.scoped)
  );

  it.effect("HM-04: a member who never opened Home gets no publish", () =>
    Effect.gen(function* () {
      const lou = yield* installed("home-lou");
      yield* refresh({ _tag: "RefreshHome", userId: lou.userId });

      expect(yield* publishes(lou)).toBe(0);
      expect(yield* homeText(lou)).toBeUndefined();
    }).pipe(Effect.scoped)
  );

  it.effect(
    "HM-07: a Slack member without an Avazal seat sees one Sign in with Slack section",
    () =>
      Effect.gen(function* () {
        const db = yield* Database;
        const mo = yield* installed("home-mo");
        yield* refresh(yield* openHome(mo));
        yield* Effect.promise(() =>
          db.delete(member).where(eq(member.userId, mo.userId))
        );
        yield* refresh({ _tag: "RefreshHome", userId: mo.userId });

        const home = yield* homeText(mo);
        expect(home).toContain("Sign in with Slack to see what you owe");
        expect(home).not.toContain("setup-steps");
      }).pipe(Effect.scoped)
  );

  it.effect(
    "HM-06: views_publish_rate_limited is retried and the final Home still lands",
    () =>
      Effect.gen(function* () {
        const fake = yield* SlackFake;
        const nat = yield* installed("home-nat");
        const job = yield* openHome(nat);
        yield* fake.refuseNext("views.publish", "views_publish_rate_limited");
        yield* refresh(job);

        expect(yield* publishes(nat)).toBe(2);
        expect(yield* homeText(nat)).toContain(
          "New asks show up here as they arrive."
        );
      }).pipe(Effect.scoped)
  );

  it.effect(
    "PD-05: the bot uninstalled during a Home publish is logged once with no retry storm",
    () =>
      Effect.gen(function* () {
        const fake = yield* SlackFake;
        const oz = yield* installed("home-oz");
        const job = yield* openHome(oz);
        yield* fake.refuseNext("views.publish", "token_revoked");
        yield* refresh(job);

        expect(yield* publishes(oz)).toBe(1);
        expect(yield* homeText(oz)).toBeUndefined();
      }).pipe(Effect.scoped)
  );
});

const decodeIntent = Schema.decodeUnknownSync(
  Schema.parseJson(AssistantIntent)
);

interface HomeBlock {
  readonly accessory?: { readonly value?: string };
  readonly block_id?: string;
}

const memberOf = (account: Installed) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(() =>
      db
        .select({
          memberId: member.id,
          organizationId: member.organizationId,
          role: member.role,
        })
        .from(member)
        .where(eq(member.userId, account.userId))
    )
  ).pipe(
    Effect.map(([found]) =>
      decodeMember({ _tag: "Member", userId: account.userId, ...found })
    )
  );

const decodeMember = Schema.decodeUnknownSync(Member);

it.live(ChatApiHarness, 180_000)(
  "App Home settings on the Slack fake",
  (it) => {
    it.effect(
      "a Home settings click saves the preference and republishes Home with it",
      () =>
        Effect.gen(function* () {
          const fake = yield* SlackFake;
          const pia = yield* installed("home-pia");
          yield* refresh(yield* openHome(pia));
          const before = yield* fake.views.home(pia.memberId);
          const blocks = (before?.blocks ?? []) as readonly HomeBlock[];
          const urgent = blocks.find(
            ({ block_id }) => block_id === "settings-urgent"
          );
          expect(JSON.stringify(urgent)).toContain("Turn on");
          const intent = decodeIntent(urgent?.accessory?.value ?? "");
          if (intent._tag !== "Call") {
            return yield* Effect.dieMessage("the switch carries no call");
          }

          const actor = yield* memberOf(pia);
          yield* Effect.flatMap(AssistantCalls, (calls) =>
            calls.run({
              _tag: "RunAssistantCall",
              actor,
              action: intent.action,
            })
          ).pipe(Effect.provide(AssistantCallsLive));
          const [job, ...others] = homeJobs(yield* queuedJobs, pia.userId);
          expect(others).toEqual([]);
          yield* refresh(job as RefreshHome);

          const after = yield* homeText(pia);
          expect(after).toContain(String.raw`*DM me urgent asks*\nOn`);
          expect(after).not.toContain("Off · they show here and in Avazal");
        }).pipe(Effect.scoped)
    );
  }
);

const ASK = "can you send the March invoice?";

const askedInDm = (account: Installed) =>
  Effect.gen(function* () {
    const fake = yield* SlackFake;
    const ingest = yield* ChatIngest;
    const labels = yield* LabelStore;
    const posted = yield* fake.post({
      channel: account.dm,
      user: SLACK.bob,
      text: ASK,
    });
    yield* ingest.receive(
      SLACK_PROVIDER_ID,
      { headers: {}, rawBody: JSON.stringify(posted.envelope) },
      { trusted: true }
    );
    const ref = {
      source: "chat" as const,
      conversationId: account.conversationOf(account.dm),
      id: posted.ts,
    };
    yield* labels.insert(
      account.organizationId,
      {
        message: ref,
        type: "other",
        typeP: Probability.make(0.9),
        asksActionP: Probability.make(0.9),
        source: "jev",
        policyVersion: 2,
      },
      null,
      new Date()
    );
    return ref;
  });

it.live(ChatApiHarness, 180_000)("App Home and Owed marks", (it) => {
  it.effect(
    "CC-07: a Home publish racing a mark done ends with the mark shown",
    () =>
      Effect.gen(function* () {
        const quin = yield* installed("home-quin");
        const opened = yield* openHome(quin);
        const ask = yield* askedInDm(quin);
        yield* refresh(opened);
        expect(yield* homeText(quin)).toContain(ASK);

        yield* Effect.all(
          [
            refresh({ _tag: "RefreshHome", userId: quin.userId }),
            quin.call(
              `/v1/assistant/owed/${ask.conversationId}/${ask.id}`,
              json("PATCH", { mark: "done" })
            ),
          ],
          { concurrency: "unbounded" }
        );
        const queued = homeJobs(yield* queuedJobs, quin.userId);
        expect(queued.length).toBeGreaterThan(0);
        yield* Effect.forEach(queued, refresh, { discard: true });

        const final = yield* homeText(quin);
        expect(final).not.toContain(ASK);
        expect(final).toContain("New asks show up here as they arrive.");
      }).pipe(Effect.scoped)
  );
});
