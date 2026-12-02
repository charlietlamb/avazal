import type { SlackNativeSettings } from "@avazal/schema/ambient/triggers/native-slack";
import type {
  Trigger,
  TriggerDraft,
  TriggerWhen,
} from "@avazal/schema/ambient/triggers/trigger";
import { ConversationId } from "@avazal/schema/chat/ids";
import { Schema } from "effect";

const isConversation = Schema.is(ConversationId);

const messageScope = (when: Extract<TriggerWhen, { _tag: "Message" }>) => {
  const { conditions } = when;
  const [where] = conditions.filter(({ fieldId }) => fieldId === "where");
  return where?.op._tag === "Is" &&
    where.op.values.length > 0 &&
    where.op.values.every(isConversation) &&
    conditions.every(
      (condition) =>
        condition === where ||
        (condition.fieldId === "prompt" && condition.op._tag === "NotEmpty")
    )
    ? where.op.values
    : undefined;
};

export const matchesNativeSource = (trigger: Trigger, conversationId: string) =>
  trigger.when._tag === "Message" &&
  messageScope(trigger.when)?.some((id) => id === conversationId) === true;

export const settingsOf = (
  trigger: Pick<
    Trigger | TriggerDraft,
    "agent" | "scope" | "routes" | "when" | "refs"
  >
): SlackNativeSettings | undefined => {
  const { agent, scope, routes, when, refs } = trigger;
  if (
    agent?._tag !== "Avazal" ||
    agent.slack === undefined ||
    scope !== "personal" ||
    routes?.length !== 1 ||
    routes[0]?._tag !== "Me" ||
    (refs?.length ?? 0) !== 0 ||
    (when._tag === "Schedule"
      ? agent.slack.recipe === "forward" || when.reads.length > 10
      : messageScope(when) === undefined ||
        (agent.slack.recipe === "forward" &&
          when.conditions.some(({ fieldId }) => fieldId === "prompt")))
  ) {
    return;
  }
  return agent.slack;
};
