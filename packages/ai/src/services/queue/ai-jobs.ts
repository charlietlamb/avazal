import { LabelArrivals } from "@avazal/ambient/ports/label-arrivals";
import { type Delivery, Outcome } from "@avazal/jobs";
import { Effect, Match, Option } from "effect";
import { type ClassifyChatJob, decodeAiJob } from "../../domain/jobs";
import { AmbientClassifier } from "../ambient/ambient-classifier";
import { Classifier } from "../classification/classify";
import { DraftReply } from "../drafts/draft-reply";

const announceLabel = (chat: ClassifyChatJob) =>
  Effect.flatMap(
    Effect.serviceOption(LabelArrivals),
    Option.match({
      onNone: () => Effect.void,
      onSome: ({ labelled }) =>
        labelled({
          message: {
            source: "chat",
            conversationId: chat.conversationId,
            id: chat.messageId,
          },
          organizationId: chat.organizationId,
        }),
    })
  );

export const runAiJob = (delivery: Delivery) =>
  Effect.gen(function* () {
    const job = yield* decodeAiJob(delivery.body);
    const classifier = yield* Classifier;
    const ambient = yield* AmbientClassifier;
    const drafts = yield* DraftReply;
    yield* Match.valueTags(job, {
      Classify: (classify) =>
        classifier.classifyAttempt(classify, delivery.receiveCount),
      ClassifyReaction: (reaction) =>
        ambient.reactAttempt(reaction, delivery.receiveCount),
      ClassifyChat: (chat) =>
        ambient
          .classifyAttempt(chat, delivery.receiveCount)
          .pipe(
            Effect.tap((result) =>
              result === "labelled" ? announceLabel(chat) : Effect.void
            )
          ),
      Draft: (draft) => drafts.run(draft),
    }).pipe(Effect.annotateLogs({ job: job._tag }));
    return Outcome.Done();
  });
