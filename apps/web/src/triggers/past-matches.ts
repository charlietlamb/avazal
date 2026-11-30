import type { PastMatchesQuery } from "@avazal/schema/ambient/triggers/past-match";
import { TriggerConditions } from "@avazal/schema/ambient/triggers/trigger";
import type { TriggerId } from "@avazal/schema/ambient/triggers/trigger-id";
import type { Conversation } from "@avazal/schema/chat/chat";
import type { Filter } from "@avazal/schema/filters/filter";
import { Option, Schema } from "effect";
import { isComplete } from "@/triggers/trigger-sentence";

const decodeWhen = Schema.decodeUnknownOption(TriggerConditions);

export const matchesQueryOf = (
  triggerId: TriggerId | null,
  when: readonly Filter[]
): PastMatchesQuery | null =>
  Option.getOrNull(
    Option.map(decodeWhen(when.filter(isComplete)), (conditions) =>
      triggerId === null
        ? { when: conditions }
        : { triggerId, when: conditions }
    )
  );

export const channelName = (
  conversationId: string,
  channels: readonly Pick<Conversation, "id" | "name">[]
) => channels.find(({ id }) => id === conversationId)?.name ?? "Direct message";
