import { latestInbound } from "@avazal/mail/reply";
import { Proposals } from "@avazal/scheduling/proposals";
import type { Acceptance, ProposedSlots } from "@avazal/schema/meeting";
import { parseAddress } from "@avazal/schema/recipient";
import type { TimeZone } from "@avazal/schema/scheduling";
import { DateTime, Effect, Option } from "effect";
import { displayName } from "../domain/address";
import { draftRecipients, recipientEmails } from "../domain/draft-recipients";
import type { PromptMessage } from "../domain/prompt-thread";
import {
  acceptancePrompt,
  acceptedSlot,
  toAcceptance,
} from "../domain/slot-acceptance";
import type { DraftContext } from "../repositories/draft-context";
import { DraftStore } from "../repositories/draft-store";
import { promptThread } from "./draft-facts";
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

const openProposal = (context: DraftContext) => {
  const draft = context.draft;
  const reply = latestInbound(context.messages);
  const offered = draft?.proposedSlots;
  return draft?.status._tag === "Sent" &&
    offered &&
    offered.slots.length > 0 &&
    reply !== undefined &&
    reply.internalDate > draft.generatedAt &&
    draft.acceptance?.messageId !== reply.id
    ? Option.some({ draft, offered, reply })
    : Option.none();
};

export const acceptSlotReply = (
  context: DraftContext,
  timeZone: TimeZone,
  ownAddresses: readonly string[]
) =>
  Effect.gen(function* () {
    const open = openProposal(context);
    if (Option.isNone(open)) {
      return Option.none<Acceptance>();
    }
    const { draft, offered, reply } = open.value;
    const now = yield* DateTime.nowAsDate;
    const acceptance = yield* classifySlotReply({
      offered,
      thread: promptThread(context),
      timeZone,
      today: now,
    });
    const slot = acceptedSlot(acceptance, offered);
    if (slot !== undefined) {
      const taken = yield* (yield* Proposals).recheck(context.userId, {
        request: offered.request,
        slots: [slot],
      });
      yield* (yield* DraftStore).writeAcceptance({
        draft,
        now,
        acceptance: {
          messageId: reply.id,
          by: displayName(parseAddress(reply.fromAddress)),
          request: offered.request,
          slot,
          attendees: recipientEmails(
            draftRecipients({
              draft,
              messages: context.messages,
              ownAddresses,
            })
          ),
          conflict: taken.length > 0,
        },
      });
    }
    yield* Effect.logInfo("slot reply classified").pipe(
      Effect.annotateLogs({ acceptance: acceptance._tag })
    );
    return Option.some(acceptance);
  }).pipe(Effect.withSpan("DraftReply.acceptReply"));
