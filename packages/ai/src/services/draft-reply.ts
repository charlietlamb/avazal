import { SecretBox, type SecretBoxError } from "@avazal/auth/secret-box";
import { Billing } from "@avazal/billing/billing";
import { makeBrandedId } from "@avazal/ids";
import { latestInbound, replyRecipients } from "@avazal/mail/reply";
import { SendAs } from "@avazal/mail/send-as";
import { replyAlias } from "@avazal/mail/send-as-domain";
import { Preferences } from "@avazal/scheduling/preferences";
import { Proposals } from "@avazal/scheduling/proposals";
import { DraftId, type DraftStatus } from "@avazal/schema/mail-ai";
import type {
  Acceptance,
  MeetingRequest,
  ProposedSlots,
} from "@avazal/schema/meeting";
import { parseAddress } from "@avazal/schema/recipient";
import type { TimeZone } from "@avazal/schema/scheduling";
import { Clock, Context, Effect, Layer, Option } from "effect";
import { displayName } from "../domain/address";
import { pickExamples } from "../domain/examples";
import type { DraftJob } from "../domain/jobs";
import { draftPrompt } from "../domain/prompt";
import type { PromptMessage } from "../domain/prompt-thread";
import { shouldDraft } from "../domain/should-draft";
import type { DraftContext } from "../repositories/draft-context";
import { DraftStore } from "../repositories/draft-store";
import { type DraftOutcome, generateChecked } from "./draft-attempts";
import { toDraftFacts } from "./draft-facts";
import { DraftModel, type DraftModelFailed } from "./draft-model";
import { extractMeetingRequest } from "./meeting-requests";
import { aliasEmails } from "./owner-aliases";
import { classifySlotReply } from "./slot-acceptances";

export type DraftResult = "ready" | "failed" | "skipped" | "unchanged";

export interface DraftReplyShape {
  readonly run: (
    job: DraftJob
  ) => Effect.Effect<DraftResult, DraftModelFailed | SecretBoxError>;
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
    const box = yield* SecretBox;
    const sendAs = yield* SendAs;
    const billing = yield* Billing;
    const preferences = yield* Preferences;
    const proposals = yield* Proposals;
    const model = Layer.succeed(DraftModel, yield* DraftModel);

    const openText = (sealed: string | null, fallback: string) =>
      sealed === null ? Effect.succeed(fallback) : box.open(sealed);

    const openThread = (context: DraftContext) =>
      Effect.forEach(context.messages, (message) =>
        Effect.map(openText(message.sealedText, message.snippet), (text) => ({
          at: message.internalDate,
          from: displayName(parseAddress(message.fromAddress)),
          fromOwner: message.fromOwner,
          text,
        }))
      );

    const promptParts = (context: DraftContext, signature: string | null) =>
      Effect.gen(function* () {
        const thread = yield* openThread(context);
        const replies = yield* Effect.forEach(
          yield* store.ownerReplies(context.accountId, context.threadId),
          (reply) =>
            Effect.map(box.open(reply.sealedText), (text) => ({
              ...reply,
              text,
            }))
        );
        const sender = latestInbound(context.messages);
        const examples = pickExamples(
          replies,
          sender ? parseAddress(sender.fromAddress).email : "",
          signature
        );
        return { thread, examples };
      });

    const openProposal = (context: DraftContext) => {
      const draft = context.draft;
      const reply = latestInbound(context.messages);
      const offered = draft?.proposedSlots;
      const awaitingReply =
        draft?.status._tag === "Sent" &&
        offered !== null &&
        offered !== undefined &&
        offered.slots.length > 0;
      return awaitingReply &&
        reply !== undefined &&
        reply.internalDate > draft.generatedAt &&
        draft.acceptance?.messageId !== reply.id
        ? Option.some({ draft, offered, reply })
        : Option.none();
    };

    const acceptReply = (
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
        const now = new Date(yield* Clock.currentTimeMillis);
        const acceptance = yield* classifySlotReply({
          offered,
          thread: yield* openThread(context),
          timeZone,
          today: now,
        }).pipe(Effect.provide(model));
        const slot =
          acceptance._tag === "Accepted"
            ? offered.slots.find(
                ({ start }) => start.toISOString() === acceptance.slotId
              )
            : undefined;
        if (slot !== undefined) {
          const taken = yield* proposals.recheck(context.userId, {
            ...offered,
            slots: [slot],
          });
          const { to, cc } = replyRecipients(ownAddresses, context.messages);
          yield* store.writeAcceptance({
            draft,
            now,
            acceptance: {
              messageId: reply.id,
              by: displayName(parseAddress(reply.fromAddress)),
              request: offered.request,
              slot,
              attendees: [...to, ...cc].map(({ email }) => email),
              conflict: taken.length > 0,
            },
          });
        }
        yield* Effect.logInfo("slot reply classified").pipe(
          Effect.annotateLogs({ acceptance: acceptance._tag })
        );
        return Option.some(acceptance);
      }).pipe(Effect.withSpan("DraftReply.acceptReply"));

    const requestFor = (
      context: DraftContext,
      thread: readonly PromptMessage[],
      timeZone: TimeZone,
      today: Date,
      acceptance: Option.Option<Acceptance>
    ) => {
      const answer = Option.getOrUndefined(acceptance);
      if (answer?._tag === "Accepted" || answer?._tag === "Declined") {
        return Effect.succeed(Option.none<MeetingRequest>());
      }
      if (answer?._tag === "CounterProposed") {
        return Effect.succeed(Option.some(answer.request));
      }
      return context.draft?.proposedSlots
        ? Effect.succeed(Option.some(context.draft.proposedSlots.request))
        : extractMeetingRequest({ thread, timeZone, today }).pipe(
            Effect.provide(model)
          );
    };

    const proposeTimes = (
      context: DraftContext,
      thread: readonly PromptMessage[],
      timeZone: TimeZone,
      today: Date,
      acceptance: Option.Option<Acceptance>
    ) =>
      Effect.gen(function* () {
        const meeting = yield* requestFor(
          context,
          thread,
          timeZone,
          today,
          acceptance
        );
        if (Option.isNone(meeting)) {
          return Option.none<ProposedSlots>();
        }
        const request = meeting.value;
        const proposed = yield* proposals.propose(
          context.userId,
          request,
          timeZone
        );
        return Option.orElseSome(proposed, () => ({
          request,
          slots: [],
          taken: [],
          computedAt: today,
        }));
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
        const aliases = yield* Effect.option(sendAs.aliases(context.accountId));
        const acceptance = yield* acceptReply(context, timeZone, [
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
        const instructions = context.settings.instructions;
        const today = new Date(yield* Clock.currentTimeMillis);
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
          draftPrompt({
            owner: context.owner,
            instructions,
            examples,
            thread,
            timeZone,
            today,
            offeredTimes,
          }),
          {
            offeredTimes,
            ownerName: context.owner.name,
            ownerStatements: [
              instructions,
              ...thread
                .filter((message) => message.fromOwner)
                .map((message) => message.text),
            ],
            signature,
            texts: [
              context.subject,
              instructions,
              ...thread.map((message) => message.text),
              ...examples.map((example) => example.text),
            ],
          }
        ).pipe(Effect.provide(model));
        const written = yield* store.writeGenerated({
          id: yield* newDraftId,
          accountId: context.accountId,
          organizationId: context.organizationId,
          threadId: context.threadId,
          messageId: decision.messageId,
          status: statusOf(outcome),
          proposedSlots: Option.getOrNull(proposed),
          model: outcome.model,
          inputTokens: outcome.usage.inputTokens,
          outputTokens: outcome.usage.outputTokens,
          requestedAt:
            job.requestedAt === undefined
              ? undefined
              : new Date(job.requestedAt),
          now: new Date(yield* Clock.currentTimeMillis),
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
