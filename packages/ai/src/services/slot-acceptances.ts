import type { Acceptance, ProposedSlots } from "@avazal/schema/meeting";
import { Effect } from "effect";
import type { PromptMessage } from "../domain/prompt-thread";
import { acceptancePrompt, toAcceptance } from "../domain/slot-acceptance";
import { DraftModel } from "./draft-model";

export const classifySlotReply = Effect.fn("DraftReply.classifySlotReply")(
  function* (input: {
    readonly offered: ProposedSlots;
    readonly thread: readonly PromptMessage[];
    readonly timeZone: string;
    readonly today: Date;
  }) {
    const model = yield* DraftModel;
    return yield* model.classifyAcceptance(acceptancePrompt(input)).pipe(
      Effect.map((reply) => toAcceptance(reply, input.offered)),
      Effect.catchAll((error) =>
        Effect.logWarning("slot reply classification failed").pipe(
          Effect.annotateLogs({ error: error._tag, reason: error.reason }),
          Effect.as<Acceptance>({ _tag: "Unclear" })
        )
      )
    );
  }
);
