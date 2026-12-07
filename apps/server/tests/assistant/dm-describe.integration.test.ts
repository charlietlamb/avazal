import { expect } from "bun:test";
import {
  Connections,
  ConnectionsLive,
} from "@avazal/agents/repositories/connections";
import { HarnessesLive } from "@avazal/agents/services/harnesses";
import { AmbientJob, type DescribeInDm } from "@avazal/ambient/domain/jobs";
import { AmbientQueue } from "@avazal/ambient/ports/ambient-queue";
import { Triggers } from "@avazal/ambient/services/triggers";
import { ChatIngest } from "@avazal/chat-sync/services/ingest/ingest";
import { Database } from "@avazal/db/client";
import { member } from "@avazal/db/schema";
import { seedMember } from "@avazal/db/testing/fixtures";
import { SlackFake } from "@avazal/fakes/slack/slack-fake";
import { TriggerDraft } from "@avazal/schema/ambient/triggers/trigger";
import { AssistantIntent } from "@avazal/schema/assistant/intent";
import { ExternalId } from "@avazal/schema/chat/ids";
import type { Member } from "@avazal/schema/principal";
import { WORKSPACE_PATHS } from "@avazal/schema/public/workspace-path";
import { SLACK_PROVIDER_ID } from "@avazal/slack/transport/wire";
import type { Session } from "@avazal/testing/auth-session";
import { TestQueue } from "@avazal/testing/aws/test-queue";
import { it } from "@avazal/testing/effect-test";
import {
  DeleteMessageCommand,
  ReceiveMessageCommand,
} from "@aws-sdk/client-sqs";
import { FetchHttpClient } from "@effect/platform";
import { and, eq } from "drizzle-orm";
import {
  Array as Arr,
  ConfigProvider,
  Effect,
  Layer,
  Option,
  Schema,
} from "effect";
import { DmDescribe } from "../../src/assistant/dm-describe";
import { ChatApiHarness } from "../chat/chat-read-harness";
import { connectSlack, SLACK } from "../chat/chat-write-harness";
import { withhold } from "../test-billing";
import { draftModel } from "../worker/worker-harness";

const BOT_USER = "U0AVAZALBOT";

const decodeJob = Schema.decodeUnknownOption(Schema.parseJson(AmbientJob));
const decodeIntent = Schema.decodeUnknownOption(
  Schema.parseJson(AssistantIntent)
);
const decodeDraft = Schema.decodeUnknownSync(TriggerDraft);

const RULE = {
  name: "Customer bug acks",
  prompt: "Tell them we're on it.",
  when: {
    kind: "message",
    type: ["bug"],
    where: ["general"],
    from: ["customers"],
  },
  routes: [{ _tag: "Thread", mode: "draft" }],
};

const drafted = (rule: object = RULE) =>
  draftModel.scriptObject({ _tag: "Object", value: { answer: rule } });

const ScriptedKeysLive = ConnectionsLive.pipe(
  Layer.provide(
    HarnessesLive.pipe(
      Layer.provide(
        Layer.setConfigProvider(
          ConfigProvider.fromJson({ AGENTS_SCRIPTED_HARNESS: true })
        )
      )
    )
  ),
  Layer.provide(FetchHttpClient.layer)
);

const sharedKey = (owner: Member) =>
  Effect.flatMap(Connections, (keys) =>
    keys.connect(owner, {
      _tag: "PasteKey",
      key: "fake_e2e_key_1234",
      shared: true,
    })
  ).pipe(Effect.orDie, Effect.provide(ScriptedKeysLive));

interface Block {
  readonly block_id?: string;
  readonly elements?: readonly {
    readonly action_id?: string;
    readonly text?: { readonly text: string };
    readonly value?: string;
    readonly url?: string;
    readonly style?: string;
  }[];
  readonly text?: { readonly text: string };
  readonly type: string;
}

const receiveBatch = Effect.flatMap(TestQueue, (queue) =>
  Effect.promise(async () => {
    const { Messages = [] } = await queue.client.send(
      new ReceiveMessageCommand({
        QueueUrl: queue.queueUrl,
        MaxNumberOfMessages: 10,
        WaitTimeSeconds: 0,
      })
    );
    await Promise.all(
      Messages.map(({ ReceiptHandle }) =>
        queue.client.send(
          new DeleteMessageCommand({
            QueueUrl: queue.queueUrl,
            ReceiptHandle,
          })
        )
      )
    );
    return Messages;
  })
);

const queuedJobs = Effect.map(
  Effect.iterate(
    { bodies: [] as readonly string[], done: false },
    {
      while: ({ done }) => !done,
      body: ({ bodies }) =>
        Effect.map(receiveBatch, (messages) => ({
          bodies: [...bodies, ...messages.map(({ Body }) => Body ?? "")],
          done: messages.length === 0,
        })),
    }
  ),
  ({ bodies }) => Arr.getSomes(bodies.map((body) => decodeJob(body)))
);

const linkSlackConnect = (session: Session) =>
  Effect.promise(async () => {
    const started = await session.post("/api/auth/oauth2/link", {
      providerId: "slack-connect",
      callbackURL: "http://localhost:3005/chat",
    });
    const { url }: { readonly url: string } = await started.json();
    const consent = await fetch(url, { redirect: "manual" });
    const callback = new URL(consent.headers.get("location") ?? "");
    await session.get(`${callback.pathname}${callback.search}`);
  });

const describeJobs = (user: string) =>
  Effect.map(queuedJobs, (jobs) =>
    jobs.filter(
      (job): job is DescribeInDm =>
        job._tag === "DescribeInDm" && job.userExternalId === user
    )
  );

const connected = (slug: string) =>
  Effect.gen(function* () {
    const fake = yield* SlackFake;
    const ingest = yield* ChatIngest;
    const connection = yield* connectSlack(slug);
    yield* linkSlackConnect(connection.session);
    const botDm = `D0BOT${connection.memberId.slice(2)}`;
    yield* fake.addConversation({
      id: botDm,
      kind: "im",
      members: [connection.memberId, BOT_USER],
    });
    const say = (text: string, channel = botDm) =>
      Effect.gen(function* () {
        const posted = yield* fake.post({
          channel,
          user: connection.memberId,
          text,
        });
        yield* ingest.receive(
          SLACK_PROVIDER_ID,
          { headers: {}, rawBody: JSON.stringify(posted.envelope) },
          { trusted: true }
        );
        return posted;
      });
    const botReplies = Effect.map(fake.conversation(botDm), (conversation) =>
      (conversation?.messages ?? []).filter(
        (message) => message.user === BOT_USER
      )
    );
    return { ...connection, botDm, say, botReplies };
  });

const describedJob = (
  account: Effect.Effect.Success<ReturnType<typeof connected>>,
  text: string
) =>
  Effect.gen(function* () {
    yield* account.say(text);
    const [job, ...others] = yield* describeJobs(account.memberId);
    expect(others).toEqual([]);
    if (job === undefined) {
      return yield* Effect.dieMessage("no describe job was enqueued");
    }
    return job;
  });

const lastReply = (
  account: Effect.Effect.Success<ReturnType<typeof connected>>
) =>
  Effect.map(account.botReplies, (replies) => {
    const reply = replies.at(-1);
    if (reply === undefined) {
      throw new Error("no bot reply");
    }
    return {
      ts: reply.ts,
      text: reply.text,
      blocks: (reply.blocks ?? []) as readonly Block[],
    };
  });

const buttonsOf = (blocks: readonly Block[]) =>
  blocks.flatMap((block) =>
    block.type === "actions" ? (block.elements ?? []) : []
  );

const saveJob = (
  job: DescribeInDm,
  reply: { readonly ts: string; readonly blocks: readonly Block[] }
): DescribeInDm => {
  const save = buttonsOf(reply.blocks).find(
    ({ action_id }) => action_id === "Call:save"
  );
  const intent = decodeIntent(save?.value ?? "");
  if (Option.isNone(intent) || intent.value._tag !== "Call") {
    throw new Error("the Save button carries no call");
  }
  expect(intent.value.action.tool).toBe("triggers_create");
  return {
    ...job,
    ts: ExternalId.make(reply.ts),
    step: { _tag: "Save", draft: decodeDraft(intent.value.action.input) },
    clickId: "1700000000.000100",
  };
};

const run = (job: DescribeInDm) =>
  Effect.flatMap(DmDescribe, (dm) => dm.run(job));

it.live(ChatApiHarness, 180_000)("DM describe", (it) => {
  it.effect(
    "a rule described in the bot DM comes back with Save, Edit and Cancel, and Save creates it as the requester",
    () =>
      Effect.gen(function* () {
        draftModel.reset();
        const ada = yield* connected("dm-ada");
        const job = yield* describedJob(
          ada,
          "When a customer reports a bug in #general, draft a reply"
        );
        expect(job.step).toEqual({
          _tag: "Describe",
          text: "When a customer reports a bug in #general, draft a reply",
        });

        const key = yield* sharedKey(job.actor);
        drafted({ ...RULE, agent: key.label });
        yield* run(job);
        const proposed = yield* lastReply(ada);
        expect(proposed.text).toBe(
          `When a message from a customer comes in <#${SLACK.general}> that fits your words, ${key.label} drafts a reply in the thread.`
        );
        expect(
          buttonsOf(proposed.blocks).map(({ text }) => text?.text)
        ).toEqual(["Save", "Edit", "Cancel"]);
        expect(
          buttonsOf(proposed.blocks).find(({ text }) => text?.text === "Edit")
            ?.url
        ).toBe(
          `https://www.avazal.com${WORKSPACE_PATHS.triggers}?describe=${encodeURIComponent(
            "When a customer reports a bug in #general, draft a reply"
          )}`
        );

        yield* run(saveJob(job, proposed));
        const triggers = yield* Effect.flatMap(Triggers, (all) =>
          all.list(job.actor)
        );
        expect(triggers).toMatchObject([
          {
            name: "When a customer reports a bug in #general, draft a reply",
            ownerId: job.actor.userId,
            enabled: true,
          },
        ]);
        const saved = yield* lastReply(ada);
        expect(saved.ts).toBe(proposed.ts);
        expect(saved.text).toBe(
          "Saved When a customer reports a bug in #general, draft a reply"
        );
      }).pipe(Effect.scoped)
  );

  it.effect(
    "a double-clicked Save, queued twice with different clicks, creates one rule",
    () =>
      Effect.gen(function* () {
        draftModel.reset();
        const queue = yield* AmbientQueue;
        const ivy = yield* connected("dm-ivy");
        const job = yield* describedJob(
          ivy,
          "When a bug comes in, draft a reply"
        );
        const key = yield* sharedKey(job.actor);
        drafted({ ...RULE, agent: key.label });
        yield* run(job);
        const save = saveJob(job, yield* lastReply(ivy));
        yield* queue.enqueue([
          { ...save, clickId: "1700000000.000401" },
          { ...save, clickId: "1700000000.000402" },
        ]);
        const saves = (yield* describeJobs(ivy.memberId)).filter(
          ({ step }) => step._tag === "Save"
        );
        expect(saves).toHaveLength(1);
        yield* Effect.forEach(saves, run, { discard: true });
        expect(
          yield* Effect.flatMap(Triggers, (all) => all.list(job.actor))
        ).toHaveLength(1);
      }).pipe(Effect.scoped)
  );

  it.effect(
    "a Clarify reply offers its choices, and a choice describes again with it",
    () =>
      Effect.gen(function* () {
        draftModel.reset();
        const bo = yield* connected("dm-bo");
        const job = yield* describedJob(bo, "watch for bugs");
        draftModel.scriptObject({
          _tag: "Object",
          value: {
            answer: {
              _tag: "Clarify",
              question: "Which channel should it watch?",
              choices: ["#general", "#secret"],
            },
          },
        });
        yield* run(job);
        const asked = yield* lastReply(bo);
        expect(asked.text).toBe("Which channel should it watch?");
        const [general, secret, cancel] = buttonsOf(asked.blocks);
        expect([
          general?.text?.text,
          secret?.text?.text,
          cancel?.text?.text,
        ]).toEqual(["#general", "#secret", "Cancel"]);
        const picked = decodeIntent(general?.value ?? "");
        expect(picked).toEqual(
          Option.some({
            _tag: "Call",
            action: {
              tool: "triggers_describe",
              input: { text: "watch for bugs\n#general" },
            },
          })
        );
      }).pipe(Effect.scoped)
  );

  it.effect(
    "DS-07: the 31st describe in a minute replies with the limit and calls no model",
    () =>
      Effect.gen(function* () {
        draftModel.reset();
        const cy = yield* connected("dm-cy");
        const job = yield* describedJob(cy, "a rule");
        const triggers = yield* Triggers;
        yield* Effect.forEach(
          Arr.range(1, 30),
          () => triggers.describe(job.actor, { text: "a rule" }),
          { concurrency: "unbounded", discard: true }
        );
        const asked = draftModel.objectRequests().length;
        yield* run(job);
        const limited = yield* lastReply(cy);
        expect(limited.text).toStartWith(
          "You've described a lot of rules in the last minute."
        );
        expect(draftModel.objectRequests().length).toBe(asked);
      }).pipe(Effect.scoped)
  );

  it.effect(
    "a team rule saved by a member who isn't an admin, even from a forged Save, is refused in the DM and not created",
    () =>
      Effect.gen(function* () {
        draftModel.reset();
        const db = yield* Database;
        const dee = yield* connected("dm-dee");
        const job = yield* describedJob(dee, "tell the team about bugs");
        const key = yield* sharedKey(job.actor);
        yield* seedMember(job.actor.organizationId, "dm_dee_heir", "owner");
        yield* Effect.promise(() =>
          db
            .update(member)
            .set({ role: "member" })
            .where(
              and(
                eq(member.userId, job.actor.userId),
                eq(member.organizationId, job.actor.organizationId)
              )
            )
        );
        const asMember = {
          ...job,
          actor: { ...job.actor, role: "member" as const },
        };
        drafted({ ...RULE, agent: key.label });
        yield* run(asMember);
        const save = saveJob(asMember, yield* lastReply(dee));
        if (save.step._tag !== "Save") {
          return yield* Effect.dieMessage("not a Save");
        }
        yield* run({
          ...save,
          step: { _tag: "Save", draft: { ...save.step.draft, scope: "team" } },
        });
        const refused = yield* lastReply(dee);
        expect(refused.text).toBe(
          "Not saved: only workspace admins can save team rules"
        );
        expect(
          yield* Effect.flatMap(Triggers, (all) => all.list(asMember.actor))
        ).toEqual([]);
      }).pipe(Effect.scoped)
  );

  it.effect(
    "the reply goes only to the requester's bot DM, never to the channel the job names",
    () =>
      Effect.gen(function* () {
        draftModel.reset();
        const fake = yield* SlackFake;
        const eve = yield* connected("dm-eve");
        const job = yield* describedJob(eve, "a rule");
        const before = yield* fake.conversation(SLACK.general);
        yield* run({ ...job, channel: ExternalId.make(SLACK.general) });
        yield* run({
          ...job,
          channel: ExternalId.make(SLACK.general),
          clickId: "1700000000.000200",
        });
        expect(yield* eve.botReplies).toEqual([]);
        expect((yield* fake.conversation(SLACK.general))?.messages).toEqual(
          before?.messages
        );
        expect(draftModel.objectRequests()).toEqual([]);
      }).pipe(Effect.scoped)
  );

  it.effect(
    "a member's message outside the bot DM, a bot's message and a thread reply enqueue nothing",
    () =>
      Effect.gen(function* () {
        const fake = yield* SlackFake;
        const ingest = yield* ChatIngest;
        const fay = yield* connected("dm-fay");
        yield* fay.say("a rule", SLACK.general);
        const fromBot = yield* fake.post({
          channel: fay.botDm,
          user: BOT_USER,
          text: "hello",
          extra: { bot_id: "B0FAKEBOT" },
        });
        const asked = yield* fake.post({
          channel: fay.botDm,
          user: fay.memberId,
          text: "first",
        });
        const threaded = yield* fake.reply({
          channel: fay.botDm,
          user: fay.memberId,
          threadTs: asked.ts,
          text: "in a thread",
        });
        yield* Effect.forEach(
          [fromBot.envelope, threaded.envelope],
          (envelope) =>
            ingest.receive(
              SLACK_PROVIDER_ID,
              { headers: {}, rawBody: JSON.stringify(envelope) },
              { trusted: true }
            ),
          { discard: true }
        );
        expect(yield* describeJobs(fay.memberId)).toEqual([]);
      }).pipe(Effect.scoped)
  );

  it.effect("with triggers off, the DM says so and calls no model", () =>
    Effect.gen(function* () {
      draftModel.reset();
      const gus = yield* connected("dm-gus");
      const job = yield* describedJob(gus, "a rule");
      yield* withhold(job.actor.organizationId, "triggers");
      yield* run(job);
      const off = yield* lastReply(gus);
      expect(off.text).toStartWith("Triggers aren't on for");
      expect(draftModel.objectRequests()).toEqual([]);
    }).pipe(Effect.scoped)
  );

  it.effect(
    "opening the Home tab enqueues a Home refresh for that member",
    () =>
      Effect.gen(function* () {
        const fake = yield* SlackFake;
        const ingest = yield* ChatIngest;
        const hal = yield* connected("dm-hal");
        const { envelope } = yield* fake.pushEvent({
          type: "app_home_opened",
          user: hal.memberId,
          tab: "home",
          event_ts: "1700000000.000300",
        });
        yield* ingest.receive(
          SLACK_PROVIDER_ID,
          { headers: {}, rawBody: JSON.stringify(envelope) },
          { trusted: true }
        );
        const homes = (yield* queuedJobs).filter(
          (job) => job._tag === "RefreshHome"
        );
        expect(homes).toHaveLength(1);
      }).pipe(Effect.scoped)
  );
});
