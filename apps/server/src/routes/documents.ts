import { DocumentSync } from "@avazal/documents/document-sync";
import { Documents } from "@avazal/documents/documents";
import { AvazalApi } from "@avazal/schema/avazal-api";
import { CurrentMember } from "@avazal/schema/principal";
import { HttpApiBuilder } from "@effect/platform";
import { Effect } from "effect";
import { DocumentSourceIdentity } from "../document-source-identity";

export const DocumentsApiLive = HttpApiBuilder.group(
  AvazalApi,
  "documents",
  (handlers) =>
    Effect.gen(function* () {
      const documents = yield* Documents;
      const sync = yield* DocumentSync;
      const identity = yield* DocumentSourceIdentity;
      return handlers
        .handle("revision", ({ path }) =>
          Effect.flatMap(CurrentMember, (member) =>
            documents.revision(member, path.id, path.revisionId)
          )
        )
        .handle("restore", ({ path, payload }) =>
          Effect.flatMap(CurrentMember, (member) =>
            documents.restore(member, { ...payload, id: path.id })
          )
        )
        .handle("connectSlack", ({ payload }) =>
          Effect.gen(function* () {
            const member = yield* CurrentMember;
            const source = yield* identity.connect(
              member,
              payload.conversationId,
              payload.fileId
            );
            return yield* sync.connect(member, source);
          })
        )
        .handle("refresh", ({ path }) =>
          Effect.flatMap(CurrentMember, (member) =>
            sync.refresh(member, path.id)
          )
        )
        .handle("publish", ({ path, payload }) =>
          Effect.flatMap(CurrentMember, (member) =>
            sync.publish(member, { ...payload, id: path.id })
          )
        )
        .handle("operation", ({ path }) =>
          Effect.flatMap(CurrentMember, (member) =>
            sync.operation(member, path.id, path.operationId)
          )
        )
        .handle("resolveDraft", ({ path, payload }) =>
          Effect.flatMap(CurrentMember, (member) =>
            documents.resolveDraft(member, { ...payload, id: path.id })
          )
        )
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
