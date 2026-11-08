import { Proposals } from "@avazal/scheduling/services/proposals";
import { Context, DateTime, Effect, Layer } from "effect";
import type { OpenProposal } from "../../repositories/drafts/draft-proposals";
import { DraftStore } from "../../repositories/drafts/draft-store";

export interface ProposalChecksShape {
  readonly recheck: (accountId: string) => Effect.Effect<number>;
}

export class ProposalChecks extends Context.Tag("@avazal/ai/ProposalChecks")<
  ProposalChecks,
  ProposalChecksShape
>() {}

const labels = (slots: readonly { readonly label: string }[]) =>
  slots.map(({ label }) => label).join("\n");

export const ProposalChecksLive = Layer.effect(
  ProposalChecks,
  Effect.gen(function* () {
    const store = yield* DraftStore;
    const proposals = yield* Proposals;

    const check = (draft: OpenProposal) =>
      Effect.gen(function* () {
        const taken = yield* proposals.recheck(
          draft.userId,
          draft.proposedSlots
        );
        if (labels(taken) === labels(draft.proposedSlots.taken)) {
          return false;
        }
        return yield* store.markTaken({
          draft,
          taken,
          now: yield* DateTime.nowAsDate,
        });
      });

    return ProposalChecks.of({
      recheck: (accountId) =>
        store.openProposals(accountId).pipe(
          Effect.flatMap((open) =>
            Effect.forEach(open, check, { concurrency: 4 })
          ),
          Effect.map((changed) => changed.filter(Boolean).length),
          Effect.withSpan("ProposalChecks.recheck"),
          Effect.annotateLogs({ accountId })
        ),
    });
  })
);
