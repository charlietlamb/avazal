import type { Transient } from "@avazal/google-sync/errors";
import type { MailAccountId } from "@avazal/mail/account";
import { toMailMessageId } from "@avazal/mail/events";
import { latestInbound } from "@avazal/mail/reply";
import { SendAs } from "@avazal/mail/send-as";
import type { Session } from "@avazal/schema/principal";
import { Clock, Context, Effect, Layer } from "effect";
import { CostWindowsConfig, windowStart } from "../domain/cost-windows";
import { isOpen } from "../domain/draft-write";
import type { AiLane } from "../domain/jobs";
import { ownerRepliedSince } from "../domain/reply-guard";
import { shouldDraft } from "../domain/should-draft";
import type { DraftContext } from "../repositories/draft-context";
import { DraftStore } from "../repositories/draft-store";
import { AiQueue, enqueueAiJobs } from "./ai-queue";
import { draftBefore, toDraftFacts } from "./draft-facts";
import { ownerAliases } from "./owner-aliases";

export interface DraftTriggerShape {
  readonly afterClassified: (
    accountId: MailAccountId,
    threadId: string,
    messageId: string,
    lane: AiLane
  ) => Effect.Effect<void, Transient>;
  readonly afterOwnerSent: (
    accountId: MailAccountId,
    threadId: string
  ) => Effect.Effect<void>;
  readonly request: (
    session: Session,
    threadId: string
  ) => Effect.Effect<boolean, Transient>;
}

export class DraftTrigger extends Context.Tag("@avazal/ai/DraftTrigger")<
  DraftTrigger,
  DraftTriggerShape
>() {}

const now = Effect.map(Clock.currentTimeMillis, (millis) => new Date(millis));

export const DraftTriggerLive = Layer.effect(
  DraftTrigger,
  Effect.gen(function* () {
    const store = yield* DraftStore;
    const sendAs = yield* SendAs;
    const queue = Layer.succeed(AiQueue, yield* AiQueue);
    const windows = yield* CostWindowsConfig;

    const enqueue = (
      context: DraftContext,
      messageId: string,
      lane: AiLane,
      requestedAt?: number
    ) =>
      enqueueAiJobs([
        {
          _tag: "Draft",
          accountId: context.accountId,
          threadId: context.threadId,
          messageId: toMailMessageId(messageId),
          ...(lane === "realtime" ? {} : { lane }),
          ...(requestedAt === undefined ? {} : { requestedAt }),
        },
      ]).pipe(Effect.provide(queue));

    const answerableSince = Effect.map(Clock.currentTimeMillis, (at) =>
      windowStart(at, windows.autoDrafts)
    );

    const markStale = (context: DraftContext) =>
      Effect.gen(function* () {
        const draft = context.draft;
        const inbound = latestInbound(context.messages);
        if (
          draft === undefined ||
          inbound === undefined ||
          !isOpen(draft.status) ||
          (draft.status._tag === "Stale" &&
            draft.status.before.messageId === inbound.id)
        ) {
          return;
        }
        yield* store.writeStatus({
          draft,
          from: ["Ready", "Stale"],
          status: {
            _tag: "Stale",
            draft: draft.status.draft,
            before: draftBefore(inbound),
          },
          now: yield* now,
        });
      });

    const afterClassified = (
      accountId: MailAccountId,
      threadId: string,
      messageId: string,
      lane: AiLane
    ) =>
      Effect.gen(function* () {
        const context = yield* store.context({ accountId, threadId });
        if (
          context === undefined ||
          latestInbound(context.messages)?.id !== messageId
        ) {
          return;
        }
        const draft = context.draft;
        const olderOpenDraft =
          draft !== undefined &&
          draft.messageId !== messageId &&
          isOpen(draft.status);
        if (olderOpenDraft) {
          yield* markStale(context);
        }
        if (olderOpenDraft && draft.editedBody !== null) {
          return;
        }
        const decision = shouldDraft(
          toDraftFacts(
            context,
            "automatic",
            messageId,
            yield* ownerAliases(sendAs, accountId),
            yield* answerableSince
          )
        );
        if (decision._tag === "Write") {
          yield* enqueue(context, decision.messageId, lane);
        }
      }).pipe(
        Effect.withSpan("DraftTrigger.afterClassified"),
        Effect.annotateLogs({ accountId, threadId, messageId, lane })
      );

    const afterOwnerSent = (accountId: MailAccountId, threadId: string) =>
      Effect.gen(function* () {
        const context = yield* store.context({ accountId, threadId });
        const draft = context?.draft;
        if (
          context === undefined ||
          draft === undefined ||
          !isOpen(draft.status) ||
          !ownerRepliedSince(context.messages, draft.messageId)
        ) {
          return;
        }
        yield* store.writeStatus({
          draft,
          from: ["Ready", "Stale"],
          status: { _tag: "Superseded" },
          now: yield* now,
        });
      }).pipe(
        Effect.withSpan("DraftTrigger.afterOwnerSent"),
        Effect.annotateLogs({ accountId, threadId })
      );

    const request = (session: Session, threadId: string) =>
      Effect.gen(function* () {
        const context = yield* store.context({
          userId: session.userId,
          threadId,
        });
        if (context === undefined) {
          return false;
        }
        const decision = shouldDraft(
          toDraftFacts(
            context,
            "requested",
            latestInbound(context.messages)?.id ?? "",
            yield* ownerAliases(sendAs, context.accountId)
          )
        );
        if (decision._tag === "Write") {
          yield* enqueue(
            context,
            decision.messageId,
            "realtime",
            yield* Clock.currentTimeMillis
          );
        }
        return true;
      }).pipe(
        Effect.withSpan("DraftTrigger.request"),
        Effect.annotateLogs({ threadId })
      );

    return DraftTrigger.of({ afterClassified, afterOwnerSent, request });
  })
);
