import { SecretBox } from "@avazal/auth/secret-box";
import { Effect } from "effect";
import { EARLIER_MESSAGES } from "../domain/state";
import { toMessageFacts } from "../domain/stored-facts";
import type { LoadedFacts } from "../repositories/ai-store";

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
  Effect.gen(function* () {
    const box = yield* SecretBox;
    const pairs = yield* Effect.forEach(
      relevantMessages(loaded).flatMap((message) =>
        message.sealedText === null
          ? []
          : [{ id: message.id, sealed: message.sealedText }]
      ),
      ({ id, sealed }) =>
        Effect.map(box.open(sealed), (text) => [id, text] as const)
    );
    return toMessageFacts({
      message: loaded.message,
      owner: loaded.owner,
      ownerAliases,
      contactThreads: loaded.contactThreads,
      thread: loaded.thread,
      texts: new Map(pairs),
    });
  });
