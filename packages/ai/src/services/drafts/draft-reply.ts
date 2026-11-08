import { Billing } from "@avazal/billing/ports/billing";
import { replyAlias } from "@avazal/mail/domain/outbox/send-as";
import { latestInbound } from "@avazal/mail/domain/replies/reply";
import { SendAs } from "@avazal/mail/services/outbox/send-as";
import { Preferences } from "@avazal/scheduling/preferences";
import { Proposals } from "@avazal/scheduling/services/proposals";
import { makeBrandedId } from "@avazal/schema/ids/make-id";
import { DraftId, type DraftStatus } from "@avazal/schema/mail/ai";
import { parseAddress } from "@avazal/schema/mail/sending/recipient";
import { Context, DateTime, Effect, Layer, Option } from "effect";
import { draftRequest } from "../../domain/drafts/draft-request";
import { shouldDraft } from "../../domain/drafts/should-draft";
import type { DraftJob } from "../../domain/jobs";
import { pickExamples } from "../../domain/prompts/examples";
import type { DraftContext } from "../../repositories/drafts/draft-context";
import { DraftStore } from "../../repositories/drafts/draft-store";
import { aliasEmails, optionalAliases } from "../owner-aliases";
import { proposeTimes } from "../scheduling/meeting-requests";
import { acceptSlotReply } from "../scheduling/slot-acceptances";
import { type DraftOutcome, generateChecked } from "./draft-attempts";
import { promptThread, toDraftFacts } from "./draft-facts";
import { DraftModel, type DraftModelFailed } from "./draft-model";

export type DraftResult = "ready" | "failed" | "skipped" | "unchanged";

export interface DraftReplyShape {
  readonly run: (job: DraftJob) => Effect.Effect<DraftResult, DraftModelFailed>;
}

export class DraftReply extends Context.Tag("@avazal/ai/DraftReply")<
  DraftReply,
  DraftReplyShape
>() {}

const newDraftId = makeBrandedId(DraftId, "mdrf");

const statusOf = (outcome: DraftOutcome): DraftStatus =>
  outcome._tag === "Accepted"
    ? { _tag: "Ready", draft: outcome.draft }
    : { _tag: "Failed", reason: outcome.reason };

export const DraftReplyLive = Layer.effect(
  DraftReply,
  Effect.gen(function* () {
    const store = yield* DraftStore;
    const sendAs = yield* SendAs;
    const billing = yield* Billing;
    const preferences = yield* Preferences;
    const proposals = yield* Proposals;
    const services = Context.make(DraftStore, store).pipe(
      Context.add(Proposals, proposals),
      Context.add(DraftModel, yield* DraftModel)
    );

    const promptParts = (context: DraftContext, signature: string | null) =>
      Effect.gen(function* () {
        const thread = promptThread(context);
        const replies = yield* store.ownerReplies(
          context.accountId,
          context.threadId
        );
        const sender = latestInbound(context.messages);
        const examples = pickExamples(
          replies,
          sender ? parseAddress(sender.fromAddress).email : "",
          signature
        );
        return { thread, examples };
      });

    const run = (job: DraftJob) =>
      Effect.gen(function* () {
        const context = yield* store.context({
          accountId: job.accountId,
          threadId: job.threadId,
        });
        if (context === undefined) {
          return "skipped" as const;
        }
        const timeZone = yield* preferences.timeZone(
          context.userId,
          context.timeZones
        );
        const trigger =
          job.requestedAt === undefined ? "automatic" : "requested";
        const aliases = yield* optionalAliases(sendAs, context.accountId);
        const acceptance = yield* acceptSlotReply(context, timeZone, [
          context.owner.email,
          ...aliasEmails(aliases),
        ]);
        const decision = shouldDraft(
          toDraftFacts(context, trigger, job.messageId, aliasEmails(aliases))
        );
        if (decision._tag === "Skip") {
          yield* Effect.logInfo("draft skipped").pipe(
            Effect.annotateLogs({ reason: decision.reason })
          );
          return "skipped" as const;
        }
        const signature = Option.match(aliases, {
          onNone: () => null,
          onSome: (found) => replyAlias(found, context.messages).signature,
        });
        const { thread, examples } = yield* promptParts(context, signature);
        const today = yield* DateTime.nowAsDate;
        const proposed = yield* proposeTimes(
          context,
          thread,
          timeZone,
          today,
          acceptance
        );
        const offeredTimes = Option.match(proposed, {
          onNone: () => [],
          onSome: ({ slots }) => slots.map(({ label }) => label),
        });
        const outcome = yield* generateChecked(
          draftRequest({
            owner: context.owner,
            instructions: context.settings.instructions,
            examples,
            thread,
            timeZone,
            today,
            offeredTimes,
            signature,
            subject: context.subject,
          })
        );
        const written = yield* store.writeGenerated({
          id: yield* newDraftId,
          accountId: context.accountId,
          organizationId: context.organizationId,
          threadId: context.threadId,
          messageId: decision.messageId,
          status: statusOf(outcome),
          proposedSlots: Option.getOrNull(proposed),
          model: outcome.model,
          requestedAt:
            job.requestedAt === undefined
              ? undefined
              : new Date(job.requestedAt),
          now: yield* DateTime.nowAsDate,
        });
        yield* Effect.logInfo("draft generated").pipe(
          Effect.annotateLogs({
            outcome: outcome._tag,
            written,
            inputTokens: outcome.usage.inputTokens,
            outputTokens: outcome.usage.outputTokens,
          })
        );
        if (!written) {
          return "unchanged" as const;
        }
        if (outcome._tag !== "Accepted") {
          return "failed" as const;
        }
        yield* billing.track({ id: context.organizationId }, "drafts");
        return "ready" as const;
      }).pipe(
        Effect.provide(services),
        Effect.withSpan("DraftReply.run"),
        Effect.annotateLogs({
          accountId: job.accountId,
          threadId: job.threadId,
          messageId: job.messageId,
        })
      );

    return DraftReply.of({ run });
  })
);
