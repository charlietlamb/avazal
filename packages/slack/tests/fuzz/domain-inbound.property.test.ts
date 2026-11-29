import { describe, expect, test } from "bun:test";
import {
  AskBlockRef,
  AssistantIntent,
  withAskRef,
} from "@avazal/schema/assistant/intent";
import { DefaultAgent } from "@avazal/schema/chat/messages/saved";
import {
  InteractionPayload,
  type InteractionView,
} from "@avazal/schema/slack/interactions";
import { submissionOf } from "@avazal/slack/mapping/interactions/submissions";
import { assertProperty, propertyTimeout } from "@avazal/testing/property/runs";
import {
  channelId,
  messageTs,
  teamId,
  userId,
} from "@avazal/testing/property/slack";
import { hostileText, oversizedText } from "@avazal/testing/property/strings";
import { Either, FastCheck, Schema } from "effect";

const OPERATION = /^[a-z]+_[a-z_]+$/;
const TRACKING = /^tracking_[a-z]+$/;
const SEGMENT = /^[A-Za-z0-9_.-]{1,40}$/;
const TRIGGER_ID = /^[0-9]{6,12}\.[0-9]{6,12}\.[a-f0-9]{8}$/;

const property = (name: string, body: () => void) =>
  test(name, body, propertyTimeout(8));

const decodePayload = Schema.decodeUnknownEither(InteractionPayload);
const decodeIntent = Schema.decodeUnknownEither(
  Schema.parseJson(AssistantIntent)
);
const decodeAgent = Schema.is(DefaultAgent);

const anyText = FastCheck.oneof(
  hostileText(),
  oversizedText(2001),
  FastCheck.string({ unit: "binary", maxLength: 60 }),
  FastCheck.constantFrom("", " ", "\u0000", "\ud800")
);

const json: FastCheck.Arbitrary<unknown> = FastCheck.jsonValue();

const nested = json.map((value) => JSON.stringify(value));

const textOrJson = FastCheck.oneof(anyText, nested);

const ref = FastCheck.record({
  source: FastCheck.constantFrom<"chat" | "mail">("chat", "mail"),
  conversationId: FastCheck.oneof(
    FastCheck.stringMatching(/^chcv_[A-Za-z0-9_-]{1,40}$/),
    anyText
  ),
  id: FastCheck.oneof(messageTs, anyText),
});

const intentJson = FastCheck.oneof(
  FastCheck.record({
    _tag: FastCheck.constant("OpenModal"),
    kind: FastCheck.oneof(
      FastCheck.constantFrom(
        "shortcut",
        "edit_draft",
        "pick_agent",
        "settings"
      ),
      anyText
    ),
    ref: FastCheck.option(ref, { nil: undefined }),
    draftId: FastCheck.option(anyText, { nil: undefined }),
  }),
  FastCheck.record({
    _tag: FastCheck.constant("Call"),
    action: FastCheck.record({
      tool: FastCheck.oneof(
        FastCheck.constantFrom("tracking_send", "owed_mark", "triggers_remove"),
        anyText
      ),
      input: FastCheck.oneof(
        FastCheck.dictionary(FastCheck.string({ maxLength: 12 }), json),
        json
      ),
    }),
  }),
  json
).map((value) => JSON.stringify(value));

const intentInput = FastCheck.oneof(intentJson, textOrJson);

describe("fuzz: hostile inbound interaction payloads decode cleanly or fail cleanly", () => {
  property(
    "SR-06/LK-12: arbitrary JSON text and arbitrary structures never throw in the interaction decoder",
    () => {
      assertProperty(
        FastCheck.property(
          FastCheck.oneof(
            textOrJson,
            json.map((value) =>
              JSON.stringify({
                type: "block_actions",
                ...(typeof value === "object" &&
                value !== null &&
                !Array.isArray(value)
                  ? value
                  : {}),
              })
            )
          ),
          (raw) => {
            const decoded = decodePayload(raw);
            expect(Either.isRight(decoded) || Either.isLeft(decoded)).toBe(
              true
            );
          }
        )
      );
    }
  );

  const action = FastCheck.record({
    type: FastCheck.constantFrom("button", "static_select", "radio_buttons"),
    action_id: anyText,
    block_id: anyText,
    value: FastCheck.option(textOrJson, { nil: undefined }),
  });

  const blockActions = FastCheck.record({
    type: FastCheck.constant("block_actions"),
    user: FastCheck.record({ id: userId }),
    team: FastCheck.record({ id: teamId }),
    trigger_id: FastCheck.stringMatching(TRIGGER_ID),
    actions: FastCheck.array(action, { maxLength: 4 }),
    channel: FastCheck.option(FastCheck.record({ id: channelId }), {
      nil: undefined,
    }),
  });

  property(
    "RX-12: a block_actions payload whose values are 2,000+ characters, empty or nested JSON decodes and keeps the values byte for byte",
    () => {
      assertProperty(
        FastCheck.property(blockActions, (payload) => {
          const decoded = decodePayload(JSON.stringify(payload));
          expect(Either.isRight(decoded)).toBe(true);
          if (
            Either.isRight(decoded) &&
            decoded.right.type === "block_actions"
          ) {
            expect(decoded.right.actions.map(({ value }) => value)).toEqual(
              payload.actions.map(({ value }) => value)
            );
          }
        })
      );
    }
  );

  property(
    "RX-13: a payload of an unknown type, or missing its user, team or trigger_id, is refused",
    () => {
      assertProperty(
        FastCheck.property(
          blockActions,
          FastCheck.constantFrom(
            "type",
            "user",
            "team",
            "trigger_id",
            "actions"
          ),
          anyText,
          (payload, field, replacement) => {
            const broken = { ...payload, [field]: undefined };
            expect(Either.isLeft(decodePayload(JSON.stringify(broken)))).toBe(
              true
            );
            const unknown = { ...payload, type: `x${replacement}` };
            expect(Either.isLeft(decodePayload(JSON.stringify(unknown)))).toBe(
              true
            );
          }
        )
      );
    }
  );

  property(
    "LK-12/LK-13: a button value or private_metadata that is not our encoded intent is refused, never thrown",
    () => {
      assertProperty(
        FastCheck.property(intentInput, (raw) => {
          const decoded = decodeIntent(raw);
          expect(Either.isRight(decoded) || Either.isLeft(decoded)).toBe(true);
          if (Either.isRight(decoded) && decoded.right._tag === "Call") {
            expect(decoded.right.action.tool).toMatch(OPERATION);
          }
        })
      );
    }
  );

  property(
    "LK-13: a forged Call with a tool name outside the operation shape is refused",
    () => {
      assertProperty(
        FastCheck.property(
          anyText.filter((tool) => !OPERATION.test(tool)),
          (tool) => {
            expect(
              Either.isLeft(
                decodeIntent(
                  JSON.stringify({ _tag: "Call", action: { tool, input: {} } })
                )
              )
            ).toBe(true);
          }
        )
      );
    }
  );

  property("LK-12: sanity, our own encoded intent decodes", () => {
    expect(
      Either.isRight(
        decodeIntent(
          JSON.stringify({
            _tag: "Call",
            action: { tool: "tracking_send", input: { draftId: "chdr_x" } },
          })
        )
      )
    ).toBe(true);
  });
});

describe("fuzz: ask block ids", () => {
  const segment = FastCheck.oneof(
    FastCheck.stringMatching(SEGMENT),
    hostileText()
      .map((text) => text.replaceAll(":", "_"))
      .filter((text) => text.length > 0)
  );

  property(
    "UX-08: any block id either round-trips exactly or is refused",
    () => {
      assertProperty(
        FastCheck.property(
          FastCheck.oneof(
            anyText,
            FastCheck.tuple(segment, segment).map(
              ([conversation, message]) => `ask:chcv_${conversation}:${message}`
            ),
            FastCheck.tuple(anyText, anyText).map(
              ([conversation, message]) => `ask:chcv_${conversation}:${message}`
            )
          ),
          (blockId) => {
            const decoded = Schema.decodeEither(AskBlockRef)(blockId);
            if (Either.isRight(decoded)) {
              expect(Schema.encodeSync(AskBlockRef)(decoded.right)).toBe(
                blockId
              );
              expect(blockId.length).toBeLessThanOrEqual(255);
              expect(blockId.split(":")).toHaveLength(3);
            }
          }
        )
      );
    }
  );

  property(
    "UX-08: a block id over 255 characters is refused even when well formed",
    () => {
      expect(
        Either.isLeft(
          Schema.decodeEither(AskBlockRef)(`ask:chcv_${"a".repeat(250)}:1`)
        )
      ).toBe(true);
    }
  );

  property(
    "LK-12: withAskRef fills, keeps or refuses by exactly the fields present and never throws",
    () => {
      assertProperty(
        FastCheck.property(
          FastCheck.constantFrom("none", "conversation", "message", "both"),
          FastCheck.oneof(
            anyText,
            segment.map((value) => `ask:chcv_${value}:${value}`)
          ),
          FastCheck.dictionary(
            FastCheck.string({ maxLength: 8 }).filter(
              (key) => key !== "conversationId" && key !== "messageId"
            ),
            json
          ),
          (present, blockId, rest) => {
            const input = {
              ...rest,
              ...(present === "conversation" || present === "both"
                ? { conversationId: "chcv_given" }
                : {}),
              ...(present === "message" || present === "both"
                ? { messageId: "9.9" }
                : {}),
            };
            const result = withAskRef({ tool: "owed_mark", input }, blockId);
            if (present === "both") {
              expect(Either.getOrThrow(result).input).toEqual(input);
            } else if (present !== "none") {
              expect(result).toEqual(
                Either.left({ _tag: "AskRefRejected", reason: "partial_ref" })
              );
            } else if (Either.isRight(result)) {
              expect(result.right.input).toMatchObject(rest);
              expect(
                Schema.encodeSync(AskBlockRef)({
                  conversationId:
                    Schema.decodeUnknownSync(AskBlockRef)(blockId)
                      .conversationId,
                  messageId:
                    Schema.decodeUnknownSync(AskBlockRef)(blockId).messageId,
                })
              ).toBe(blockId);
            } else {
              expect(result.left.reason).toBe("bad_block_id");
            }
          }
        )
      );
    }
  );
});

type OpenModal = Extract<AssistantIntent, { readonly _tag: "OpenModal" }>;

const GOOD_REF = {
  source: "chat" as const,
  conversationId: "chcv_support",
  id: "1764325140.001100",
};

const fieldValue = FastCheck.record({
  type: FastCheck.constantFrom(
    "static_select",
    "radio_buttons",
    "plain_text_input"
  ),
  value: FastCheck.option(FastCheck.oneof(anyText, FastCheck.constant(null)), {
    nil: undefined,
  }),
  selected_option: FastCheck.option(
    FastCheck.oneof(
      FastCheck.record({ value: textOrJson }),
      FastCheck.constant(null)
    ),
    { nil: undefined }
  ),
});

const blockKey = FastCheck.constantFrom(
  "action",
  "agent",
  "ship",
  "issue",
  "reply",
  "other"
);

const state: FastCheck.Arbitrary<InteractionView["state"]> = FastCheck.option(
  FastCheck.record({
    values: FastCheck.dictionary(
      blockKey,
      FastCheck.dictionary(
        FastCheck.constantFrom(
          "action",
          "OpenModal:action",
          "agent",
          "ship",
          "issue",
          "reply",
          "x"
        ),
        fieldValue
      )
    ),
  }),
  { nil: undefined }
);

const modalIntent: FastCheck.Arbitrary<OpenModal> = FastCheck.record({
  _tag: FastCheck.constant("OpenModal" as const),
  kind: FastCheck.constantFrom<OpenModal["kind"]>(
    "shortcut",
    "edit_draft",
    "pick_agent",
    "settings"
  ),
  ref: FastCheck.option(FastCheck.oneof(FastCheck.constant(GOOD_REF), ref), {
    nil: undefined,
  }),
  draftId: FastCheck.option(anyText, { nil: undefined }),
}).map(({ ref: found, draftId, ...rest }) => ({
  ...rest,
  ...(found === undefined ? {} : { ref: found }),
  ...(draftId === undefined ? {} : { draftId }),
}));

describe("fuzz: view submissions map to a call, an error or a skip", () => {
  property(
    "RX-13/LK-12: any state and any metadata give Call, Invalid or Skip and never throw",
    () => {
      assertProperty(
        FastCheck.property(modalIntent, state, (intent, values) => {
          const result = submissionOf(intent, values);
          expect(["Call", "Invalid", "Skip"]).toContain(result._tag);
        })
      );
    }
  );

  property(
    "LK-12: a call always carries the ask from the metadata's chat ref, never one from the form fields",
    () => {
      assertProperty(
        FastCheck.property(modalIntent, state, (intent, values) => {
          const result = submissionOf(intent, values);
          if (result._tag !== "Call") {
            return;
          }
          expect(intent.ref?.source).toBe("chat");
          for (const { input, tool } of result.actions) {
            expect(tool).toMatch(TRACKING);
            expect(input).toMatchObject({
              conversationId: intent.ref?.conversationId,
              messageId: intent.ref?.id,
            });
          }
        })
      );
    }
  );

  property(
    "LK-12: a mail or half-formed ref, and an edit without a draft, skip instead of calling",
    () => {
      assertProperty(
        FastCheck.property(modalIntent, state, (intent, values) => {
          const result = submissionOf(intent, values);
          const chat =
            intent.ref?.source === "chat" &&
            intent.ref.conversationId.startsWith("chcv_") &&
            intent.ref.id.length > 0;
          if (!chat) {
            expect(result._tag).toBe("Skip");
          }
          if (intent.kind === "edit_draft" && intent.draftId === undefined) {
            expect(result._tag).toBe("Skip");
          }
          if (intent.kind === "settings") {
            expect(result._tag).toBe("Skip");
          }
        })
      );
    }
  );

  property(
    "RX-13: a start-agent call only ever carries a decoded agent pick",
    () => {
      assertProperty(
        FastCheck.property(state, (values) => {
          const result = submissionOf(
            { _tag: "OpenModal", kind: "pick_agent", ref: GOOD_REF },
            values
          );
          if (result._tag === "Call") {
            for (const { input } of result.actions) {
              expect(decodeAgent(input.agent)).toBe(true);
            }
          }
        })
      );
    }
  );

  property(
    "RX-13: sanity, a blank reply is an error on the reply field and a real one sends exactly its trimmed text",
    () => {
      const edit = (value: string) =>
        submissionOf(
          {
            _tag: "OpenModal",
            kind: "edit_draft",
            ref: GOOD_REF,
            draftId: "chdr_x",
          },
          {
            values: { reply: { reply: { type: "plain_text_input", value } } },
          }
        );
      expect(edit("   ")._tag).toBe("Invalid");
      const sent = edit(`  ${"é".repeat(2500)}  `);
      expect(sent._tag).toBe("Call");
      if (sent._tag === "Call") {
        expect(sent.actions[0].input.body).toBe("é".repeat(2500));
      }
    }
  );
});
