import { Documents } from "@avazal/documents/documents";
import { AvazalApi } from "@avazal/schema/avazal-api";
import { CurrentMember } from "@avazal/schema/principal";
import { HttpApiBuilder } from "@effect/platform";
import { Effect } from "effect";

export const DocumentsApiLive = HttpApiBuilder.group(
  AvazalApi,
  "documents",
  (handlers) =>
    Effect.gen(function* () {
      const documents = yield* Documents;
      return handlers
        .handle("list", () =>
          Effect.flatMap(CurrentMember, documents.list).pipe(
            Effect.map((nodes) => ({ nodes }))
          )
        )
        .handle("read", ({ path }) =>
          Effect.flatMap(CurrentMember, (member) =>
            documents.read(member, path.id)
          )
        )
        .handle("create", ({ payload }) =>
          Effect.flatMap(CurrentMember, (member) =>
            documents.create(member, payload)
          )
        )
        .handle("save", ({ path, payload }) =>
          Effect.flatMap(CurrentMember, (member) =>
            documents.save(member, { ...payload, id: path.id })
          )
        )
        .handle("saveDraft", ({ path, payload }) =>
          Effect.flatMap(CurrentMember, (member) =>
            documents.saveDraft(member, { ...payload, id: path.id })
          )
        )
        .handle("move", ({ path, payload }) =>
          Effect.flatMap(CurrentMember, (member) =>
            documents.move(member, { ...payload, id: path.id })
          )
        )
        .handle("archive", ({ path, payload }) =>
          Effect.flatMap(CurrentMember, (member) =>
            documents.archive(member, { ...payload, id: path.id })
          )
        )
        .handle("history", ({ path }) =>
          Effect.flatMap(CurrentMember, (member) =>
            documents.history(member, path.id)
          ).pipe(Effect.map((revisions) => ({ revisions })))
        );
    })
);
