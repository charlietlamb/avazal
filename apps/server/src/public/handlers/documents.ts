import type { DocumentId, FileNode } from "@avazal/schema/documents/documents";
import { PublicApi } from "@avazal/schema/public/public-api";
import { HttpApiBuilder } from "@effect/platform";
import { Array as Arr, Effect, Option } from "effect";
import { delegate } from "../delegate";
import { paginate } from "../page";

interface NodeFilters {
  readonly parentId?: DocumentId | null;
  readonly query?: string;
}

const matches =
  ({ parentId, query }: NodeFilters) =>
  (node: FileNode) =>
    (parentId === undefined || node.parentId === parentId) &&
    (query === undefined ||
      node.name.toLowerCase().includes(query.toLowerCase()));

export const foldersOf = (nodes: readonly FileNode[], node: FileNode) => {
  const byId = new Map(nodes.map((entry) => [entry.id, entry]));
  return Arr.unfold(node.parentId, (id) =>
    Option.fromNullable(id === null ? undefined : byId.get(id)).pipe(
      Option.map((folder) => [folder, folder.parentId] as const)
    )
  ).toReversed();
};

export const PublicDocumentsLive = HttpApiBuilder.group(
  PublicApi,
  "documents",
  (handlers) =>
    handlers
      .handle("list", ({ payload }) =>
        paginate(
          "documents.list",
          payload,
          {
            key: (node) => [node.updatedAt, node.id],
            order: ["desc", "asc"],
          },
          (api) =>
            api.documents
              .list()
              .pipe(Effect.map(({ nodes }) => nodes.filter(matches(payload))))
        )
      )
      .handle("get", ({ payload }) =>
        delegate((api) => api.documents.read({ path: payload }))
      )
      .handle("context", ({ payload }) =>
        delegate((api) =>
          Effect.all(
            {
              document: api.documents.read({ path: payload }),
              list: api.documents.list(),
              workItems: api.workDocuments.backlinks({
                path: { documentId: payload.id },
              }),
            },
            { concurrency: "unbounded" }
          ).pipe(
            Effect.map(({ document, list, workItems }) => ({
              document,
              folders: foldersOf(list.nodes, document.node),
              workItems,
            }))
          )
        )
      )
      .handle("create", ({ payload }) =>
        delegate((api) => api.documents.create({ payload }))
      )
      .handle("update", ({ payload: { id, ...save } }) =>
        delegate((api) => api.documents.save({ path: { id }, payload: save }))
      )
      .handle("move", ({ payload: { id, ...move } }) =>
        delegate((api) => api.documents.move({ path: { id }, payload: move }))
      )
      .handle("delete", ({ payload: { id, ...archive } }) =>
        delegate((api) =>
          api.documents.archive({ path: { id }, payload: archive })
        )
      )
      .handle("history", ({ payload }) =>
        paginate(
          "documents.history",
          payload,
          {
            key: (revision) => [revision.createdAt, revision.id],
            order: ["desc", "asc"],
          },
          (api) =>
            api.documents
              .history({ path: { id: payload.id } })
              .pipe(Effect.map(({ revisions }) => revisions))
        )
      )
      .handle("revision", ({ payload }) =>
        delegate((api) => api.documents.revision({ path: payload }))
      )
      .handle("restore", ({ payload: { id, ...restore } }) =>
        delegate((api) =>
          api.documents.restore({ path: { id }, payload: restore })
        )
      )
      .handle("draft", ({ payload: { id, ...draft } }) =>
        delegate((api) =>
          api.documents.saveDraft({ path: { id }, payload: draft })
        )
      )
      .handle("resolve", ({ payload: { id, ...draft } }) =>
        delegate((api) =>
          api.documents.resolveDraft({ path: { id }, payload: draft })
        )
      )
      .handle("publish", ({ payload: { id, ...publish } }) =>
        delegate((api) =>
          api.documents.publish({ path: { id }, payload: publish })
        )
      )
      .handle("operation", ({ payload }) =>
        delegate((api) => api.documents.operation({ path: payload }))
      )
      .handle("refresh", ({ payload }) =>
        delegate((api) => api.documents.refresh({ path: payload }))
      )
);
