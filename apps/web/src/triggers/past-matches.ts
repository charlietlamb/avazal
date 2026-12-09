import type { PastMatchesQuery } from "@avazal/schema/ambient/triggers/past-match";
import { TriggerConditions } from "@avazal/schema/ambient/triggers/trigger";
import type { TriggerId } from "@avazal/schema/ambient/triggers/trigger-id";
import type { Conversation } from "@avazal/schema/chat/chat";
import { Option, Schema } from "effect";
import type { WhenSources } from "@/triggers/trigger-model";
import { isComplete } from "@/triggers/trigger-sentence";
import { findSource } from "@/triggers/when-values";

const decodeWhen = Schema.decodeUnknownOption(TriggerConditions);

export const matchesQueryOf = (
  triggerId: TriggerId | null,
  when: WhenSources & { readonly fitsPrompt: boolean }
): PastMatchesQuery | null => {
  const message = findSource(when, "Message");
  return message === undefined
    ? null
    : Option.getOrNull(
        Option.map(
          decodeWhen(message.conditions.filter(isComplete)),
          (conditions) => ({
            ...(triggerId === null ? {} : { triggerId }),
            when: conditions,
            fitsPrompt: when.fitsPrompt,
          })
        )
      );
};

export const channelName = (
  conversationId: string,
  channels: readonly Pick<Conversation, "id" | "name">[]
) => channels.find(({ id }) => id === conversationId)?.name ?? "Direct message";
