import { SmartLabels } from "@avazal/ai/smart-labels";
import type {
  SmartLabelId,
  SmartLabelInput,
  ThreadLabelRequest,
} from "@avazal/schema/mail-ai";
import { CurrentMember } from "@avazal/schema/principal";
import { HttpApiError } from "@effect/platform";
import { Effect } from "effect";
import { dependencyUnreachable } from "./send-errors";

const notFound = () => new HttpApiError.NotFound();

export const listLabels = () =>
  Effect.gen(function* () {
    return yield* (yield* SmartLabels).list(yield* CurrentMember);
  }).pipe(Effect.withSpan("LabelsApi.list"));

interface CreateCall {
  readonly payload: SmartLabelInput;
}

export const createLabel = ({ payload }: CreateCall) =>
  Effect.gen(function* () {
    return yield* (yield* SmartLabels).create(yield* CurrentMember, payload);
  }).pipe(
    Effect.catchTag("Transient", dependencyUnreachable),
    Effect.withSpan("LabelsApi.create")
  );

interface LabelCall {
  readonly path: { readonly labelId: SmartLabelId };
}

export const updateLabel = ({ path, payload }: LabelCall & CreateCall) =>
  Effect.gen(function* () {
    return yield* (yield* SmartLabels).update(
      yield* CurrentMember,
      path.labelId,
      payload
    );
  }).pipe(
    Effect.catchTags({
      LabelNotFound: notFound,
      Transient: dependencyUnreachable,
    }),
    Effect.withSpan("LabelsApi.update"),
    Effect.annotateLogs({ labelId: path.labelId })
  );

export const removeLabel = ({ path }: LabelCall) =>
  Effect.gen(function* () {
    yield* (yield* SmartLabels).remove(yield* CurrentMember, path.labelId);
  }).pipe(
    Effect.catchTag("LabelNotFound", notFound),
    Effect.withSpan("LabelsApi.remove"),
    Effect.annotateLogs({ labelId: path.labelId })
  );

export const previewLabel = ({ payload }: CreateCall) =>
  Effect.gen(function* () {
    return yield* (yield* SmartLabels)
      .preview(yield* CurrentMember, payload)
      .pipe(Effect.orDie);
  }).pipe(Effect.withSpan("LabelsApi.preview"));

interface ThreadLabelCall {
  readonly path: { readonly labelId: SmartLabelId; readonly threadId: string };
  readonly payload: ThreadLabelRequest;
}

export const applyThreadLabel = ({ path, payload }: ThreadLabelCall) =>
  Effect.gen(function* () {
    yield* (yield* SmartLabels).applyToThread(
      yield* CurrentMember,
      path.threadId,
      path.labelId,
      payload.apply
    );
  }).pipe(
    Effect.catchTags({
      LabelNotFound: notFound,
      ThreadNotFound: notFound,
      Transient: dependencyUnreachable,
    }),
    Effect.withSpan("LabelsApi.applyToThread"),
    Effect.annotateLogs({ threadId: path.threadId, labelId: path.labelId })
  );
