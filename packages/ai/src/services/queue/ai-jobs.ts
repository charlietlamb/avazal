import { type Delivery, Outcome } from "@avazal/jobs";
import { Effect, Match } from "effect";
import { decodeAiJob } from "../../domain/jobs";
import { ChatClassifier } from "../ambient/chat-classifier";
import { Classifier } from "../classification/classify";
import { DraftReply } from "../drafts/draft-reply";

export const runAiJob = (delivery: Delivery) =>
  Effect.gen(function* () {
    const job = yield* decodeAiJob(delivery.body);
    yield* Match.valueTags(job, {
      Classify: (classify) =>
        Effect.flatMap(Classifier, (classifier) =>
          classifier.classifyAttempt(classify, delivery.receiveCount)
        ),
      Draft: (draft) =>
        Effect.flatMap(DraftReply, (drafts) => drafts.run(draft)),
      ChatClassify: (chat) =>
        Effect.flatMap(ChatClassifier, (classifier) =>
          classifier.classifyAttempt(chat, delivery.receiveCount)
        ),
    }).pipe(Effect.annotateLogs({ job: job._tag }));
    return Outcome.Done();
  });
