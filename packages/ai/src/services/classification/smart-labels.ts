import type {
  LabelPreview,
  SmartLabel,
  SmartLabelId,
  SmartLabelInput,
} from "@avazal/schema/mail/ai";
import {
  LabelLimitReached,
  LabelNameTaken,
} from "@avazal/schema/mail/api/labels";
import type { Session } from "@avazal/schema/principal";
import type { Transient } from "@avazal/schema/providers/errors";
import { Clock, Context, Duration, Effect, Layer } from "effect";
import {
  LabelNotFound,
  type ThreadNotFound,
} from "../../domain/labels/label-errors";
import { AiStore } from "../../repositories/ai-store";
import type { LabelWrite } from "../../repositories/labels/label-rows";
import { LabelStore } from "../../repositories/labels/label-store";
import { Jev, type JevError } from "../jev/jev";
import { AiQueue } from "../queue/ai-queue";
import { previewLabel } from "./label-preview";
import { applyThreadLabel, enqueueLabelsOnly } from "./thread-label";

export interface SmartLabelsShape {
  readonly applyToThread: (
    owner: Session,
    threadId: string,
    labelId: SmartLabelId,
    apply: boolean | null
  ) => Effect.Effect<void, LabelNotFound | ThreadNotFound | Transient>;
  readonly create: (
    owner: Session,
    input: SmartLabelInput
  ) => Effect.Effect<SmartLabel, LabelLimitReached | LabelNameTaken>;
  readonly list: (owner: Session) => Effect.Effect<readonly SmartLabel[]>;
  readonly preview: (
    owner: Session,
    input: SmartLabelInput
  ) => Effect.Effect<LabelPreview, JevError>;
  readonly remove: (
    owner: Session,
    labelId: SmartLabelId
  ) => Effect.Effect<void, LabelNotFound>;
  readonly update: (
    owner: Session,
    labelId: SmartLabelId,
    input: SmartLabelInput
  ) => Effect.Effect<SmartLabel, LabelNotFound | LabelNameTaken>;
}

export class SmartLabels extends Context.Tag("@avazal/ai/SmartLabels")<
  SmartLabels,
  SmartLabelsShape
>() {}

const BACKFILL_WINDOW = Duration.days(14);
const BACKFILL_LIMIT = 5000;

type SavedLabel = Extract<LabelWrite, { _tag: "Saved" }>;

const saved = (
  write: LabelWrite
): Effect.Effect<
  SavedLabel,
  LabelLimitReached | LabelNameTaken | LabelNotFound
> => {
  switch (write._tag) {
    case "Saved":
      return Effect.succeed(write);
    case "LimitReached":
      return Effect.fail(new LabelLimitReached());
    case "NameTaken":
      return Effect.fail(new LabelNameTaken());
    case "NotFound":
      return Effect.fail(new LabelNotFound());
    default:
      return Effect.die(write satisfies never);
  }
};

const asksDifferently = (before: SmartLabel | null, after: SmartLabel) =>
  before === null ||
  before.name !== after.name ||
  before.description !== after.description;

export const SmartLabelsLive = Layer.effect(
  SmartLabels,
  Effect.gen(function* () {
    const labels = yield* LabelStore;
    const store = yield* AiStore;
    const services = Context.make(LabelStore, labels).pipe(
      Context.add(AiStore, store),
      Context.add(Jev, yield* Jev),
      Context.add(AiQueue, yield* AiQueue)
    );

    const backfill = (owner: Session) =>
      Effect.gen(function* () {
        const at = yield* Clock.currentTimeMillis;
        const messages = yield* labels.inbound(owner.userId, {
          since: new Date(at - Duration.toMillis(BACKFILL_WINDOW)),
          limit: BACKFILL_LIMIT,
        });
        yield* enqueueLabelsOnly(messages);
      });

    const save = (owner: Session, write: Effect.Effect<LabelWrite>) =>
      Effect.gen(function* () {
        const result = yield* Effect.flatMap(write, saved);
        if (asksDifferently(result.previous, result.label)) {
          yield* backfill(owner).pipe(
            Effect.tapErrorCause((cause) =>
              Effect.logWarning("smart label backfill not queued", cause)
            ),
            Effect.ignore
          );
        }
        return result.label;
      }).pipe(Effect.provide(services));

    return SmartLabels.of({
      list: (owner) =>
        labels
          .list(owner)
          .pipe(
            Effect.withSpan("SmartLabels.list"),
            Effect.annotateLogs({ userId: owner.userId })
          ),
      create: (owner, input) =>
        save(owner, labels.create(owner, input)).pipe(
          Effect.catchTag("LabelNotFound", Effect.die),
          Effect.withSpan("SmartLabels.create"),
          Effect.annotateLogs({ userId: owner.userId })
        ),
      update: (owner, labelId, input) =>
        save(owner, labels.update(owner, labelId, input)).pipe(
          Effect.catchTag("LabelLimitReached", Effect.die),
          Effect.withSpan("SmartLabels.update"),
          Effect.annotateLogs({ labelId })
        ),
      remove: (owner, labelId) =>
        Effect.gen(function* () {
          if (!(yield* labels.remove(owner, labelId))) {
            return yield* new LabelNotFound();
          }
        }).pipe(
          Effect.withSpan("SmartLabels.remove"),
          Effect.annotateLogs({ labelId })
        ),
      preview: (owner, input) =>
        previewLabel(owner.userId, input).pipe(
          Effect.provide(services),
          Effect.withSpan("SmartLabels.preview"),
          Effect.annotateLogs({ userId: owner.userId })
        ),
      applyToThread: (owner, threadId, labelId, apply) =>
        applyThreadLabel(owner, threadId, labelId, apply).pipe(
          Effect.provide(services),
          Effect.withSpan("SmartLabels.applyToThread"),
          Effect.annotateLogs({ threadId, labelId })
        ),
    });
  })
);
