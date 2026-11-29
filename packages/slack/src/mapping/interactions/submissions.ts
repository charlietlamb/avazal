import type { AskAction } from "@avazal/schema/agents/runs/events";
import type { MessageRef } from "@avazal/schema/ambient/classification";
import type { AssistantIntent } from "@avazal/schema/assistant/intent";
import { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import { DefaultAgent } from "@avazal/schema/chat/messages/saved";
import { ObjectRef } from "@avazal/schema/refs/object-ref";
import type { InteractionView } from "@avazal/schema/slack/interactions";
import { Data, Option, Schema } from "effect";
import { ShortcutChoice } from "../../render/modals";

type OpenModal = Extract<AssistantIntent, { readonly _tag: "OpenModal" }>;

export type Submission = Data.TaggedEnum<{
  Call: { readonly actions: readonly [AskAction, ...AskAction[]] };
  Invalid: { readonly errors: Readonly<Record<string, string>> };
  Skip: { readonly reason: string };
}>;
const { Call, Invalid, Skip } = Data.taggedEnum<Submission>();

const ChatRef = Schema.Struct({
  source: Schema.Literal("chat"),
  conversationId: ConversationId,
  id: ExternalId,
});

const decodeRef = Schema.decodeUnknownOption(ChatRef);
const decodeAgent = Schema.decodeUnknownOption(Schema.parseJson(DefaultAgent));
const decodeChoice = Schema.decodeUnknownOption(ShortcutChoice);
const decodeObject = Schema.decodeUnknownOption(Schema.parseJson(ObjectRef));

interface Ask {
  readonly conversationId: string;
  readonly messageId: string;
}

type State = InteractionView["state"];

const fieldOf = (state: State, blockId: string) =>
  Option.fromNullable(state?.values[blockId]?.[blockId]);

const pickOf = (state: State, blockId: string, actionId = blockId) =>
  Option.flatMap(
    Option.fromNullable(state?.values[blockId]?.[actionId]?.selected_option),
    ({ value }) => Option.some(value)
  );

const textOf = (state: State, blockId: string) =>
  Option.flatMap(fieldOf(state, blockId), ({ value }) =>
    Option.fromNullable(value?.trim() || undefined)
  );

const askOf = (ref: MessageRef) =>
  Option.map(decodeRef(ref), (chat) => ({
    conversationId: chat.conversationId,
    messageId: chat.id,
  }));

type Input = Readonly<Record<string, unknown>>;

const action = (tool: string, input: Input): AskAction => ({ tool, input });

const call = (tool: string, input: Input) =>
  Call({ actions: [action(tool, input)] });

const objectOf = (state: State, blockId: string) =>
  Option.flatMap(pickOf(state, blockId), decodeObject);

const watch = (ask: Ask, state: State) => {
  const claim = action("tracking_claim", { ...ask, signal: false });
  return Call({
    actions: Option.match(objectOf(state, "ship"), {
      onNone: () => [claim],
      onSome: (objectRef) => [
        claim,
        action("tracking_link", { ...ask, objectRef }),
      ],
    }),
  });
};

const link = (ask: Ask, state: State) =>
  Option.match(objectOf(state, "issue"), {
    onNone: () => Invalid({ errors: { action: "Pick an issue to link." } }),
    onSome: (objectRef) => call("tracking_link", { ...ask, objectRef }),
  });

const startAgent = (ask: Ask, state: State) =>
  Option.match(Option.flatMap(pickOf(state, "agent"), decodeAgent), {
    onNone: () => Invalid({ errors: { agent: "Pick an agent to start." } }),
    onSome: (agent) => call("tracking_start", { ...ask, agent }),
  });

const shortcut = (ask: Ask, state: State): Submission =>
  Option.match(
    Option.flatMap(pickOf(state, "action", "OpenModal:action"), decodeChoice),
    {
      onNone: () => Invalid({ errors: { action: "Pick an action." } }),
      onSome: (choice) => {
        switch (choice) {
          case "claim":
            return call("tracking_claim", { ...ask });
          case "start_agent":
            return startAgent(ask, state);
          case "watch":
            return watch(ask, state);
          case "link":
            return link(ask, state);
          default:
            return choice satisfies never;
        }
      },
    }
  );

const editDraft = (ask: Ask, intent: OpenModal, state: State): Submission => {
  if (intent.draftId === undefined) {
    return Skip({ reason: "edit_draft without a draft" });
  }
  const draftId = intent.draftId;
  return Option.match(textOf(state, "reply"), {
    onNone: () => Invalid({ errors: { reply: "Write a reply to send." } }),
    onSome: (body) => call("tracking_send", { ...ask, draftId, body }),
  });
};

export const submissionOf = (intent: OpenModal, state: State): Submission => {
  const ask = Option.flatMap(Option.fromNullable(intent.ref), askOf);
  if (Option.isNone(ask)) {
    return Skip({ reason: `${intent.kind} without a chat message` });
  }
  switch (intent.kind) {
    case "shortcut":
      return shortcut(ask.value, state);
    case "pick_agent":
      return startAgent(ask.value, state);
    case "edit_draft":
      return editDraft(ask.value, intent, state);
    case "settings":
      return Skip({ reason: "settings are changed from Home" });
    default:
      return intent.kind satisfies never;
  }
};
