import { Membership } from "@avazal/auth/membership/membership";
import { Database } from "@avazal/db/client";
import {
  DocumentId,
  type DocumentId as Id,
} from "@avazal/schema/documents/documents";
import { type Member, OrganizationId, UserId } from "@avazal/schema/principal";
import { DateTime, Effect, Option, Schema } from "effect";
import { documentContent, sourceOf } from "../document-content";
import { databaseCall } from "../repositories/database-call";
import { DocumentProviders } from "../sources/document-providers";
import { DocumentSourceAccess } from "../sources/source-access";
import { type BindingRow, makeSyncRepository } from "./sync-repository";

export const documentRefresh = Effect.gen(function* () {
  const db = yield* Database;
  const members = yield* Membership;
  const providers = yield* DocumentProviders;
  const access = yield* DocumentSourceAccess;
  const { prepare, readAs, revisionMarkdown } = yield* documentContent;
  const sync = makeSyncRepository(db);
  const refresh = (member: Member, id: Id) =>
    Effect.gen(function* () {
      const binding = yield* databaseCall(() =>
        sync.binding(member.organizationId, id)
      );
      const permission = yield* access.check(member, binding);
      const remote = yield* providers.read(member, binding);
      const base = binding.baseRevisionId
        ? yield* revisionMarkdown(
            member.organizationId,
            id,
            binding.baseRevisionId
          )
        : null;
      const revision =
        base === remote.markdown
          ? null
          : yield* prepare(
              member,
              id,
              remote.markdown,
              binding.baseRevisionId,
              "remote"
            );
      const time = yield* DateTime.nowAsDate;
      yield* databaseCall(() => sync.import(binding, revision, time));
      return yield* readAs(member, id, sourceOf(binding, permission));
    }).pipe(Effect.withSpan("DocumentSync.refresh"));
  const unavailable = (binding: BindingRow, reason: string) =>
    Effect.gen(function* () {
      if (binding.unavailableAt === null) {
        yield* Effect.logWarning("Connected document became unavailable").pipe(
          Effect.annotateLogs({ reason })
        );
      }
      const time = yield* DateTime.nowAsDate;
      yield* databaseCall(() => sync.unavailable(binding, time));
    });
  const refreshBinding = (binding: BindingRow) =>
    Effect.gen(function* () {
      const member = yield* members.lookup(
        UserId.make(binding.actorId),
        OrganizationId.make(binding.organizationId)
      );
      if (Option.isNone(member)) {
        return yield* unavailable(binding, "ActorNotMember");
      }
      yield* refresh(
        member.value,
        Schema.decodeUnknownSync(DocumentId)(binding.documentId)
      );
      if (binding.unavailableAt !== null) {
        yield* Effect.logInfo("Connected document available again");
      }
    }).pipe(
      Effect.catchAll((error) => unavailable(binding, error._tag)),
      Effect.annotateLogs({
        documentId: binding.documentId,
        workspaceId: binding.workspaceId,
      })
    );
  return { refresh, refreshBinding };
});
