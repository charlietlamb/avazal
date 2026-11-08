import { toMessageFacts } from "../../domain/facts/stored-facts";
import { EARLIER_MESSAGES } from "../../domain/state";
import type { LoadedFacts } from "../../repositories/ai-store";

const relevantMessages = (loaded: LoadedFacts) => {
  const position = loaded.thread.findIndex(
    (message) => message.id === loaded.message.id
  );
  return loaded.thread.slice(
    Math.max(position - EARLIER_MESSAGES, 0),
    position + 1
  );
};

export const readFacts = (
  loaded: LoadedFacts,
  ownerAliases: readonly string[]
) =>
  toMessageFacts({
    message: loaded.message,
    owner: loaded.owner,
    ownerAliases,
    contactThreads: loaded.contactThreads,
    thread: loaded.thread,
    texts: new Map(
      relevantMessages(loaded).flatMap((message) =>
        message.text === null ? [] : [[message.id, message.text] as const]
      )
    ),
  });
