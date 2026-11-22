import { Documents } from "@avazal/documents/documents";
import { DocumentSync } from "@avazal/documents/sync/document-sync";
import { AvazalApi } from "@avazal/schema/api/avazal-api";
import { CurrentMember, type Member } from "@avazal/schema/principal";
import { HttpApiBuilder } from "@effect/platform";
import { Duration, Effect } from "effect";
import { DocumentSourceIdentity } from "../adapters/document-source-identity";
import { withChannelNames } from "../refs/with-channel-names";

const asMember =
  (name: string) =>
  <A, E, R>(run: (member: Member) => Effect.Effect<A, E, R>) =>
    Effect.flatMap(CurrentMember, run).pipe(
      Effect.withSpan(`DocumentsApi.${name}`)
    );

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
          asMember("revision")((member) =>
            documents.revision(member, path.id, path.revisionId)
          )
        )
        .handle("restore", ({ path, payload }) =>
          asMember("restore")((member) =>
            documents.restore(member, { ...payload, id: path.id })
          )
        )
        .handle("connectSlack", ({ payload }) =>
          asMember("connectSlack")((member) =>
            identity
              .connect(member, payload.conversationId, payload.fileId)
              .pipe(Effect.flatMap((source) => sync.connect(member, source)))
          )
        )
        .handle("refresh", ({ path }) =>
          asMember("refresh")((member) => sync.refresh(member, path.id))
        )
        .handle("publish", ({ path, payload }) =>
          asMember("publish")((member) =>
            sync.publish(member, { ...payload, id: path.id })
          )
        )
        .handle("operation", ({ path }) =>
          asMember("operation")((member) =>
            sync.operation(member, path.id, path.operationId)
          )
        )
        .handle("resolveDraft", ({ path, payload }) =>
          asMember("resolveDraft")((member) =>
            documents.resolveDraft(member, { ...payload, id: path.id })
          )
        )
        .handle("list", () =>
          asMember("list")((member) =>
            documents.list(member).pipe(
              Effect.timed,
              Effect.tap(([d]) => Effect.sync(() => require("node:fs").appendFileSync("/tmp/probe-server.log", ["PROBE list total", Duration.toMillis(d)))].join(" ") + "\n"),
              Effect.map(([, n]) => n),
              Effect.flatMap(withChannelNames(member)),
              Effect.timed,
              Effect.tap(([d]) => Effect.sync(() => require("node:fs").appendFileSync("/tmp/probe-server.log", ["PROBE with names", Duration.toMillis(d)))].join(" ") + "\n"),
              Effect.map(([, n]) => n),
              Effect.map((nodes) => ({ nodes }))
            )
          )
        )
        .handle("read", ({ path }) =>
          asMember("read")((member) => documents.read(member, path.id))
        )
        .handle("create", ({ payload }) =>
          asMember("create")((member) => documents.create(member, payload))
        )
        .handle("save", ({ path, payload }) =>
          asMember("save")((member) =>
            documents.save(member, { ...payload, id: path.id })
          )
        )
        .handle("saveDraft", ({ path, payload }) =>
          asMember("saveDraft")((member) =>
            documents.saveDraft(member, { ...payload, id: path.id })
          )
        )
        .handle("move", ({ path, payload }) =>
          asMember("move")((member) =>
            documents.move(member, { ...payload, id: path.id })
          )
        )
        .handle("archive", ({ path, payload }) =>
          asMember("archive")((member) =>
            documents.archive(member, { ...payload, id: path.id })
          )
        )
        .handle("history", ({ path }) =>
          asMember("history")((member) =>
            Effect.map(documents.history(member, path.id), (revisions) => ({
              revisions,
            }))
          )
        );
    })
);
