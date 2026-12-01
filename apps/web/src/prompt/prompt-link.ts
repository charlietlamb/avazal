import type { PromptRef } from "@avazal/schema/ambient/triggers/prompt";
import type { Conversation } from "@avazal/schema/chat/chat";
import type { PromptValue } from "@/prompt/prompt-dom";

const CHANNEL_WORD = /#([\w-]+)/g;

export const linkedPrompt = (
  text: string,
  channels: readonly Pick<Conversation, "id" | "name">[]
): PromptValue => ({
  text,
  refs: [...text.matchAll(CHANNEL_WORD)].flatMap((match): PromptRef[] => {
    const [word, name] = match;
    const channel = channels.find((candidate) => candidate.name === name);
    return channel === undefined || name === undefined
      ? []
      : [
          {
            kind: "channel",
            id: channel.id,
            label: name,
            start: match.index,
            end: match.index + word.length,
          },
        ];
  }),
});
