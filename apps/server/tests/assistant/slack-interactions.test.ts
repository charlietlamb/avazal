import { describe, expect, test } from "bun:test";
import { toConversationId, toExternalId } from "@avazal/schema/chat/ids";
import { messageId } from "@avazal/schema/public/ids";
import { it } from "@avazal/testing/effect-test";
import {
  assertAsyncProperty,
  propertyTimeout,
} from "@avazal/testing/property/runs";
import { messageTs } from "@avazal/testing/property/slack";
import { hostileText } from "@avazal/testing/property/strings";
import {
  Effect,
  Either,
  FastCheck,
  Fiber,
  Option,
  Ref,
  TestClock,
} from "effect";
import {
  ALICE,
  ALICE_MEMBER,
  BOB,
  BOB_MEMBER,
  blockAction,
  CLICK_TS,
  callValue,
  interactionsWith,
  type Options,
  signed,
  TEAM,
} from "./slack-interactions-support";

const ASK = "ask:chcv_support:1764339360.000900";
const BOT_DM = "D0ALICEBOT";
const REPLY_TS = "1764319280.000300";
const DRAFT = {
  name: "Customer bug acks",
  scope: "personal",
  when: {
    sources: [
      {
        _tag: "Message",
        conditions: [{ fieldId: "type", op: { _tag: "Is", values: ["bug"] } }],
      },
    ],
  },
  agent: { _tag: "Avazal" },
  prompt: "Tell them we're on it.",
  routes: [{ _tag: "Thread", mode: "draft" }],
};

const describeClick = (
  action: { readonly actionId: string; readonly value?: string },
  blockId = "describe-actions"
) => ({
  type: "block_actions",
  user: { id: ALICE },
  team: { id: TEAM },
  trigger_id: "13345224609.738474920.8088930838d88f008e0",
  channel: { id: BOT_DM },
  message: { ts: REPLY_TS },
  actions: [
    {
      type: "button",
      action_id: action.actionId,
      action_ts: CLICK_TS,
      block_id: blockId,
      ...(action.value === undefined ? {} : { value: action.value }),
    },
  ],
});
const MARK_DONE = callValue("asks_update", { mark: "done" });

const receive = (payload: unknown, options: Options = {}) =>
  Effect.gen(function* () {
    const harness = yield* interactionsWith(options);
    const request = yield* signed(payload);
    const reply = yield* harness.interactions.receive(request, {
      trusted: false,
    });
    return { ...harness, reply };
  });

const jobsOf = (payload: unknown) =>
  Effect.flatMap(receive(payload), ({ jobs }) => Ref.get(jobs));

const pickIn = (blockId: string) =>
  Effect.runPromise(
    jobsOf(blockAction({ blockId, type: "overflow", value: MARK_DONE }))
  );

const spelled = (input: Readonly<Record<string, unknown>>) =>
  `ask:${String(input.id).replace("@", ":")}`;

describe("SlackInteractions", () => {
  it.effect("a user-only assistant grant does not enable another member", () =>
    Effect.gen(function* () {
      const click = (user: string) =>
        blockAction({ blockId: ASK, type: "overflow", value: MARK_DONE }, user);
      const options = { assistantUserId: ALICE_MEMBER.userId };
      const alice = yield* receive(click(ALICE), options);
      const bob = yield* receive(click(BOB), options);
      expect(
        (yield* Ref.get(alice.jobs)).map(({ actor }) => actor.userId)
      ).toEqual([ALICE_MEMBER.userId]);
      expect(yield* Ref.get(bob.jobs)).toEqual([]);
    })
  );

  it.effect("SR-06 a bad signature is rejected before any lookup", () =>
    Effect.gen(function* () {
      const { interactions, jobs, lookups } = yield* interactionsWith();
      const request = yield* signed(
        blockAction({ blockId: ASK, type: "overflow", value: MARK_DONE }),
        "another-secret"
      );
      const result = yield* Effect.either(
        interactions.receive(request, { trusted: false })
      );
      expect(Either.isLeft(result) && result.left._tag).toBe(
        "InvalidSignature"
      );
      expect(yield* Ref.get(lookups)).toEqual([]);
      expect(yield* Ref.get(jobs)).toEqual([]);
    })
  );

  it.effect("SR-06 an unsigned request is rejected", () =>
    Effect.gen(function* () {
      const { interactions } = yield* interactionsWith();
      const request = yield* signed(
        blockAction({ blockId: ASK, value: MARK_DONE })
      );
      const result = yield* Effect.either(
        interactions.receive(
          { headers: {}, rawBody: request.rawBody },
          { trusted: false }
        )
      );
      expect(Either.isLeft(result)).toBe(true);
    })
  );

  it.effect(
    "SR-10 an interaction from another team is ignored before any member lookup, with no job",
    () =>
      Effect.gen(function* () {
        const { jobs, lookups, reply } = yield* receive(
          blockAction({ blockId: ASK, value: MARK_DONE }, ALICE, "T0OTHER")
        );
        expect(Option.isNone(reply)).toBe(true);
        expect(yield* Ref.get(lookups)).toEqual(["actor:T0OTHER"]);
        expect(yield* Ref.get(jobs)).toEqual([]);
      })
  );

  it.effect(
    "AK-10 a Slack click by a non-member is ignored with nothing sent",
    () =>
      Effect.gen(function* () {
        const { jobs, reply } = yield* receive(
          blockAction({ blockId: ASK, value: MARK_DONE }, "U0STRANGER")
        );
        expect(Option.isNone(reply)).toBe(true);
        expect(yield* Ref.get(jobs)).toEqual([]);
      })
  );

  it.effect(
    "a Slack user who resolves to two actors is ignored before any member lookup, with no job",
    () =>
      Effect.gen(function* () {
        const { jobs, lookups, reply } = yield* receive(
          blockAction({ blockId: ASK, type: "overflow", value: MARK_DONE }),
          { duplicateActor: true }
        );
        expect(Option.isNone(reply)).toBe(true);
        expect(yield* Ref.get(lookups)).toEqual([`actor:${TEAM}`]);
        expect(yield* Ref.get(jobs)).toEqual([]);
      })
  );

  it.effect("AK-11 an org without the assistant is ignored", () =>
    Effect.gen(function* () {
      const { jobs } = yield* receive(
        blockAction({ blockId: ASK, type: "overflow", value: MARK_DONE }),
        { assistant: false }
      );
      expect(yield* Ref.get(jobs)).toEqual([]);
    })
  );

  it.effect("socket mode skips the signature check", () =>
    Effect.gen(function* () {
      const { interactions, jobs } = yield* interactionsWith();
      const request = yield* signed(
        blockAction({ blockId: ASK, type: "overflow", value: MARK_DONE })
      );
      yield* interactions.receive(
        { headers: {}, rawBody: request.rawBody },
        { trusted: true }
      );
      expect((yield* Ref.get(jobs)).length).toBe(1);
    })
  );
});

describe("AssistantIntents", () => {
  it.effect(
    "a button's Call is queued as the clicker with its exact action",
    () =>
      Effect.gen(function* () {
        const input = {
          id: "chcv_support@1764319260.000100",
          mark: "done",
        };
        const jobs = yield* jobsOf(
          blockAction({
            blockId: "owed-yours",
            value: callValue("asks_update", input),
          })
        );
        expect(jobs).toEqual([
          {
            _tag: "RunAssistantCall",
            actor: ALICE_MEMBER,
            action: { tool: "asks_update", input },
            clickId: CLICK_TS,
          },
        ]);
        expect(jobs[0]?.actor).not.toHaveProperty("agent");
      })
  );

  it.effect(
    "an overflow pick in an ask block takes its ask from the block_id",
    () =>
      Effect.gen(function* () {
        const jobs = yield* jobsOf(
          blockAction({ blockId: ASK, type: "overflow", value: MARK_DONE })
        );
        expect(jobs.map((job) => job.action)).toEqual([
          {
            tool: "asks_update",
            input: {
              mark: "done",
              id: "chcv_support@1764339360.000900",
            },
          },
        ]);
      })
  );

  it.effect(
    "an input that already names its ask keeps it over the block_id",
    () =>
      Effect.gen(function* () {
        const jobs = yield* jobsOf(
          blockAction({
            blockId: ASK,
            type: "overflow",
            value: callValue("asks_update", {
              mark: "done",
              id: "chcv_other@9.000001",
            }),
          })
        );
        expect(jobs.map((job) => job.action.input.id)).toEqual([
          "chcv_other@9.000001",
        ]);
      })
  );

  test.each([
    "ask:",
    "ask:chcv_support",
    "ask:support:1764339360.000900",
    "ask:chcv_a:b:1764339360.000900",
    "ask:chcv_support:1764339360.000900:U0OTHER",
  ])("a malformed ask block %p queues nothing", async (blockId) => {
    expect(await pickIn(blockId)).toEqual([]);
  });

  it.effect(
    "LK-12 a block_id naming another member's ask still runs as the clicker",
    () =>
      Effect.gen(function* () {
        const jobs = yield* jobsOf(
          blockAction(
            {
              blockId: "ask:chcv_dm_alice:1764339360.000900",
              type: "overflow",
              value: MARK_DONE,
            },
            BOB
          )
        );
        expect(jobs.map((job) => job.actor)).toEqual([BOB_MEMBER]);
      })
  );

  it.effect(
    "LK-12 private_metadata tampered to another user's ask runs as the payload user",
    () =>
      Effect.gen(function* () {
        const jobs = yield* jobsOf({
          type: "view_submission",
          user: { id: BOB },
          team: { id: TEAM },
          view: {
            id: "V0MODAL",
            callback_id: "shortcut",
            hash: "1764339400.Ab12Cd34",
            private_metadata: JSON.stringify({
              _tag: "OpenModal",
              kind: "shortcut",
              ref: {
                source: "chat",
                conversationId: "chcv_dm_alice",
                id: "1764339360.000900",
              },
            }),
            state: {
              values: {
                action: {
                  "OpenModal:action": {
                    type: "radio_buttons",
                    selected_option: { value: "claim" },
                  },
                },
              },
            },
          },
        });
        expect(jobs).toEqual([
          {
            _tag: "RunAssistantCall",
            actor: BOB_MEMBER,
            action: {
              tool: "asks_update",
              input: {
                id: "chcv_dm_alice@1764339360.000900",
                claimed: true,
              },
            },
            clickId: "V0MODAL:1764339400.Ab12Cd34",
          },
        ]);
      })
  );

  it.effect(
    "Watch with a pick queues the claim then asks_update link, as the payload user, under one click",
    () =>
      Effect.gen(function* () {
        const ask = {
          conversationId: "chcv_dm_alice",
          messageId: "1764339360.000900",
        };
        const link = {
          _tag: "Issue",
          objectRef: {
            _tag: "LinearIssue",
            workspace: "acme",
            identifier: "ENG-412",
          },
        };
        const pick = (value: string) => ({
          type: "static_select",
          selected_option: { value },
        });
        const jobs = yield* jobsOf({
          type: "view_submission",
          user: { id: BOB },
          team: { id: TEAM },
          view: {
            id: "V0MODAL",
            callback_id: "shortcut",
            hash: "1764339400.Ab12Cd34",
            private_metadata: JSON.stringify({
              _tag: "OpenModal",
              kind: "shortcut",
              ref: {
                source: "chat",
                conversationId: ask.conversationId,
                id: ask.messageId,
              },
            }),
            state: {
              values: {
                action: { "OpenModal:action": pick("watch") },
                ship: { ship: pick(JSON.stringify(link)) },
              },
            },
          },
        });
        expect(
          jobs.map(({ actor, action, clickId }) => ({ actor, action, clickId }))
        ).toEqual([
          {
            actor: BOB_MEMBER,
            action: {
              tool: "asks_update",
              input: {
                id: messageId(ask.conversationId, ask.messageId),
                claimed: true,
                signal: false,
              },
            },
            clickId: "V0MODAL:1764339400.Ab12Cd34",
          },
          {
            actor: BOB_MEMBER,
            action: {
              tool: "asks_update",
              input: { id: messageId(ask.conversationId, ask.messageId), link },
            },
            clickId: "V0MODAL:1764339400.Ab12Cd34",
          },
        ]);
      })
  );

  it.effect("LK-12 a modal whose metadata carries a Call runs nothing", () =>
    Effect.gen(function* () {
      const jobs = yield* jobsOf({
        type: "view_submission",
        user: { id: BOB },
        team: { id: TEAM },
        view: {
          id: "V0MODAL",
          callback_id: "shortcut",
          private_metadata: MARK_DONE,
        },
      });
      expect(jobs).toEqual([]);
    })
  );

  it.effect(
    "LK-13 a forged Call is queued only as the clicker, with no agent, for the op to authorise",
    () =>
      Effect.gen(function* () {
        const jobs = yield* jobsOf(
          blockAction(
            {
              blockId: "owed-yours",
              value: callValue("messages_send", {
                conversationId: "chcv_ceo_only",
                text: "approved",
                actor: "usr_alice",
              }),
            },
            BOB
          )
        );
        expect(jobs.map((job) => job.actor)).toEqual([BOB_MEMBER]);
        expect(jobs[0]?.actor).not.toHaveProperty("agent");
      })
  );

  it.effect("an unknown action value is acknowledged and queues nothing", () =>
    Effect.gen(function* () {
      const { jobs, reply } = yield* receive(
        blockAction({ blockId: "owed-yours", value: "not json" })
      );
      expect(Option.isNone(reply)).toBe(true);
      expect(yield* Ref.get(jobs)).toEqual([]);
    })
  );

  test.each([
    "shortcut",
    "pick_agent",
  ])("a button's OpenModal %s opens that modal for its ask", async (kind) => {
    const modals = await Effect.runPromise(
      Effect.flatMap(
        receive(
          blockAction({
            blockId: "ask-actions",
            value: JSON.stringify({
              _tag: "OpenModal",
              kind,
              ref: {
                source: "chat",
                conversationId: "chcv_support",
                id: "1.000001",
              },
            }),
          })
        ),
        ({ modals: opened }) => Ref.get(opened)
      )
    );
    expect(modals.map((modal) => modal.callback_id)).toEqual([kind]);
    expect(JSON.parse(modals[0]?.private_metadata ?? "{}")).toMatchObject({
      kind,
      ref: { conversationId: "chcv_support", id: "1.000001" },
    });
  });

  it.effect(
    "BD-035 Edit on a draft opens the reply modal prefilled for its owner, and nothing for anyone else",
    () =>
      Effect.gen(function* () {
        const ask = {
          source: "chat" as const,
          conversationId: toConversationId("chcv_support"),
          id: toExternalId("1764147060.000700"),
        };
        const edit = {
          owner: ALICE_MEMBER,
          edit: {
            ask,
            author: "Lena Fischer",
            workspace: "Mintlify",
            channel: "C0SUPPORT",
            draftId: "chdr_csv_export",
            fixedBy: "PR #1284",
            quote: "Can someone look today?",
            reply: "Fixed and rolling out now.",
          },
        };
        const click = (user: string) =>
          blockAction(
            {
              blockId: "draft-actions",
              value: JSON.stringify({
                _tag: "OpenModal",
                kind: "edit_draft",
                ref: ask,
                draftId: "chdr_csv_export",
              }),
            },
            user
          );
        const mine = yield* receive(click(ALICE), { edit });
        const [modal, ...more] = yield* Ref.get(mine.modals);
        expect(more).toEqual([]);
        expect(modal?.callback_id).toBe("edit_draft");
        expect(modal?.blocks.at(-1)).toMatchObject({
          block_id: "reply",
          element: { initial_value: "Fixed and rolling out now." },
        });
        const theirs = yield* receive(click(BOB), { edit });
        expect(yield* Ref.get(theirs.modals)).toEqual([]);
      })
  );

  it.effect("RX-14 a closed modal is acknowledged and queues nothing", () =>
    Effect.gen(function* () {
      const { jobs, reply } = yield* receive({
        type: "view_closed",
        user: { id: ALICE },
        team: { id: TEAM },
        view: { id: "V0MODAL", callback_id: "shortcut" },
      });
      expect(Option.isNone(reply)).toBe(true);
      expect(yield* Ref.get(jobs)).toEqual([]);
    })
  );

  it.effect(
    "the message shortcut opens the actions modal for the message",
    () =>
      Effect.gen(function* () {
        const { modals } = yield* receive({
          type: "message_action",
          user: { id: ALICE },
          team: { id: TEAM },
          trigger_id: "13345224609.738474920.8088930838d88f008e0",
          callback_id: "avazal_actions",
          channel: { id: "C0SUPPORT" },
          message: { ts: "1764339360.000900", text: "can someone look?" },
        });
        const [modal] = yield* Ref.get(modals);
        expect(modal?.callback_id).toBe("shortcut");
        expect(JSON.parse(modal?.private_metadata ?? "{}")).toMatchObject({
          _tag: "OpenModal",
          kind: "shortcut",
          ref: { conversationId: "chcv_support", id: "1764339360.000900" },
        });
      })
  );

  it.effect(
    "RX-13 a submission missing its pick returns Slack's field errors",
    () =>
      Effect.gen(function* () {
        const { reply } = yield* receive({
          type: "view_submission",
          user: { id: ALICE },
          team: { id: TEAM },
          view: {
            id: "V0MODAL",
            callback_id: "shortcut",
            private_metadata: JSON.stringify({
              _tag: "OpenModal",
              kind: "shortcut",
              ref: {
                source: "chat",
                conversationId: "chcv_support",
                id: "1.000001",
              },
            }),
            state: { values: {} },
          },
        });
        expect(Option.getOrUndefined(reply)).toEqual({
          response_action: "errors",
          errors: { action: "Pick an action." },
        });
      })
  );

  it.effect(
    "RX-12 a views.open slower than Slack's window is logged, not a failure",
    () =>
      Effect.gen(function* () {
        const { interactions, modals } = yield* interactionsWith({
          openDelay: "3 seconds",
        });
        const request = yield* signed(
          blockAction({
            blockId: "ask-actions",
            value: JSON.stringify({
              _tag: "OpenModal",
              kind: "shortcut",
              ref: {
                source: "chat",
                conversationId: "chcv_support",
                id: "1.000001",
              },
            }),
          })
        );
        const fiber = yield* Effect.fork(
          interactions.receive(request, { trusted: false })
        );
        yield* TestClock.adjust("3 seconds");
        const reply = yield* Fiber.join(fiber);
        expect(Option.isNone(reply)).toBe(true);
        expect(yield* Ref.get(modals)).toEqual([]);
      })
  );
});

const conversationBody = FastCheck.stringMatching(/^[A-Za-z0-9_-]{1,40}$/);

describe("ask block_id properties", () => {
  test(
    "a well-formed ask block fills exactly its own ids",
    () =>
      assertAsyncProperty(
        FastCheck.asyncProperty(
          conversationBody,
          messageTs,
          async (body, ts) => {
            const jobs = await pickIn(`ask:chcv_${body}:${ts}`);
            return (
              JSON.stringify(jobs.map((job) => job.action.input)) ===
              JSON.stringify([{ mark: "done", id: `chcv_${body}@${ts}` }])
            );
          }
        )
      ),
    propertyTimeout(5)
  );

  test(
    "a forged ask block queues nothing or exactly the ask it spells, as the clicker",
    () =>
      assertAsyncProperty(
        FastCheck.asyncProperty(
          FastCheck.oneof(
            FastCheck.tuple(conversationBody, messageTs, hostileText()).map(
              ([body, ts, noise]) => `ask:chcv_${body}:${ts}${noise}`
            ),
            FastCheck.tuple(hostileText(), messageTs).map(
              ([noise, ts]) => `ask:chcv_${noise}:${ts}`
            ),
            hostileText().map((noise) => `ask:${noise}`)
          ),
          async (blockId) => {
            const jobs = await pickIn(blockId);
            return jobs.every(
              (job) =>
                job.actor.userId === ALICE_MEMBER.userId &&
                spelled(job.action.input) === blockId
            );
          }
        )
      ),
    propertyTimeout(5)
  );
});

describe("DM describe clicks", () => {
  it.effect(
    "Save queues a DescribeInDm Save for the clicker's reply, carrying the draft, and runs no assistant call",
    () =>
      Effect.gen(function* () {
        const { describes, jobs, reply } = yield* receive(
          describeClick({
            actionId: "Call:save",
            value: callValue("triggers_create", DRAFT),
          })
        );
        expect(Option.isNone(reply)).toBe(true);
        expect(yield* Ref.get(jobs)).toEqual([]);
        expect(yield* Ref.get(describes)).toMatchObject([
          {
            _tag: "DescribeInDm",
            actor: ALICE_MEMBER,
            userExternalId: ALICE,
            channel: BOT_DM,
            ts: REPLY_TS,
            step: { _tag: "Save", draft: DRAFT },
            clickId: CLICK_TS,
          },
        ]);
      })
  );

  it.effect("a Clarify choice queues a Describe with its words", () =>
    Effect.gen(function* () {
      const { describes } = yield* receive(
        describeClick({
          actionId: "Call:choice-0",
          value: callValue("triggers_describe", {
            text: "watch for bugs\n#support",
          }),
        })
      );
      expect(yield* Ref.get(describes)).toMatchObject([
        { step: { _tag: "Describe", text: "watch for bugs\n#support" } },
      ]);
    })
  );

  it.effect("a forged Save whose draft doesn't decode queues nothing", () =>
    Effect.gen(function* () {
      const { describes, jobs } = yield* receive(
        describeClick({
          actionId: "Call:save",
          value: callValue("triggers_create", { ...DRAFT, name: "" }),
        })
      );
      expect(yield* Ref.get(describes)).toEqual([]);
      expect(yield* Ref.get(jobs)).toEqual([]);
    })
  );

  it.effect(
    "Cancel updates the reply inline to say nothing was saved and queues nothing",
    () =>
      Effect.gen(function* () {
        const { describes, jobs, updates } = yield* receive(
          describeClick({ actionId: "describe:cancel" })
        );
        expect((yield* Ref.get(updates)).map(({ text }) => text)).toEqual([
          "Cancelled. Nothing was saved.",
        ]);
        expect(yield* Ref.get(describes)).toEqual([]);
        expect(yield* Ref.get(jobs)).toEqual([]);
      })
  );

  it.effect("a describe click by a non-member queues nothing", () =>
    Effect.gen(function* () {
      const { describes, updates } = yield* receive({
        ...describeClick({
          actionId: "Call:save",
          value: callValue("triggers_create", DRAFT),
        }),
        user: { id: "U0STRANGER" },
      });
      expect(yield* Ref.get(describes)).toEqual([]);
      expect(yield* Ref.get(updates)).toEqual([]);
    })
  );
});
