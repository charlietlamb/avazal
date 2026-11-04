import { SmartLabels } from "@avazal/ai/smart-labels";
import { AvazalApi } from "@avazal/schema/avazal-api";
import { CurrentMember } from "@avazal/schema/principal";
import { HttpApiBuilder } from "@effect/platform";
import { Effect } from "effect";
import { dependencyUnreachable, notFound } from "../../http/api-errors";

export const LabelsApiLive = HttpApiBuilder.group(
  AvazalApi,
  "labels",
  (handlers) =>
    Effect.gen(function* () {
      const labels = yield* SmartLabels;

      return handlers
        .handle("list", () =>
          Effect.flatMap(CurrentMember, labels.list).pipe(
            Effect.withSpan("LabelsApi.list")
          )
        )
        .handle("create", ({ payload }) =>
          Effect.flatMap(CurrentMember, (member) =>
            labels.create(member, payload)
          ).pipe(
            Effect.catchTag("Transient", dependencyUnreachable),
            Effect.withSpan("LabelsApi.create")
          )
        )
        .handle("update", ({ path, payload }) =>
          Effect.flatMap(CurrentMember, (member) =>
            labels.update(member, path.labelId, payload)
          ).pipe(
            Effect.catchTags({
              LabelNotFound: notFound,
              Transient: dependencyUnreachable,
            }),
            Effect.withSpan("LabelsApi.update"),
            Effect.annotateLogs({ labelId: path.labelId })
          )
        )
        .handle("remove", ({ path }) =>
          Effect.flatMap(CurrentMember, (member) =>
            labels.remove(member, path.labelId)
          ).pipe(
            Effect.catchTag("LabelNotFound", notFound),
            Effect.withSpan("LabelsApi.remove"),
            Effect.annotateLogs({ labelId: path.labelId })
          )
        )
        .handle("preview", ({ payload }) =>
          Effect.flatMap(CurrentMember, (member) =>
            labels.preview(member, payload)
          ).pipe(Effect.orDie, Effect.withSpan("LabelsApi.preview"))
        )
        .handle("applyToThread", ({ path, payload }) =>
          Effect.flatMap(CurrentMember, (member) =>
            labels.applyToThread(
              member,
              path.threadId,
              path.labelId,
              payload.apply
            )
          ).pipe(
            Effect.catchTags({
              LabelNotFound: notFound,
              ThreadNotFound: notFound,
              Transient: dependencyUnreachable,
            }),
            Effect.withSpan("LabelsApi.applyToThread"),
            Effect.annotateLogs({
              threadId: path.threadId,
              labelId: path.labelId,
            })
          )
        );
    })
);
