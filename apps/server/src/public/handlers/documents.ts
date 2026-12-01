import type { FileNode } from "@avazal/schema/documents/documents";
import { PublicApi } from "@avazal/schema/public/public-api";
import { HttpApiBuilder } from "@effect/platform";
import { Effect } from "effect";
import { delegate, delegateWith } from "../delegate";
import { documentItem } from "../documents/item";
import {
  applyChange,
  checkChange,
  publishDocument,
  readDocument,
} from "../documents/operations";
import { documentIdOf, documentRef } from "../documents/ref";
import { createDocument, documentSources } from "../documents/sources";
import { paginate } from "../page";

interface NodeFilters {
  readonly parentId?: FileNode["parentId"];
  readonly query?: string;
}

const matches =
  ({ parentId, query }: NodeFilters) =>
  (node: FileNode) =>
    (parentId === undefined || node.parentId === parentId) &&
    (query === undefined ||
      node.name.toLowerCase().includes(query.toLowerCase()));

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
            key: (item) => [item.updatedAt ?? "", item.id],
            order: ["desc", "asc"],
          },
          (api) =>
            api.documents.list().pipe(
              Effect.flatMap(({ nodes }) =>
                Effect.forEach(
                  payload.source === undefined
                    ? Object.values(documentSources)
                    : [documentSources[payload.source]],
                  (source) =>
                    source.list(api, nodes.filter(matches(payload)), payload)
                )
              ),
              Effect.map((lists) => lists.flat())
            )
        )
      )
      .handle("get", ({ payload }) =>
        Effect.flatMap(documentRef(payload.id), (ref) =>
          delegateWith(
            (api) => readDocument(api, ref, payload),
            ({ document, ...extras }) => documentItem(document, extras)
          )
        )
      )
      .handle("create", ({ payload }) =>
        delegate((api) => createDocument(api, payload))
      )
      .handle("update", ({ payload: { id: target, ...change } }) =>
        Effect.zipRight(
          checkChange(change),
          Effect.flatMap(documentRef(target), (ref) =>
            delegateWith(
              (api) =>
                Effect.flatMap(documentIdOf(api, ref), (id) =>
                  applyChange(api, id, change)
                ),
              (document) => documentItem(document)
            )
          )
        )
      )
      .handle("delete", ({ payload }) =>
        Effect.flatMap(documentRef(payload.id), (ref) =>
          delegate((api) =>
            Effect.flatMap(documentIdOf(api, ref), (id) =>
              api.documents.archive({
                path: { id },
                payload: { expectedVersion: payload.expectedVersion },
              })
            )
          )
        )
      )
      .handle("revisions", ({ payload }) =>
        Effect.flatMap(documentRef(payload.id), (ref) =>
          paginate(
            "documents.revisions",
            payload,
            {
              key: (revision) => [revision.createdAt, revision.id],
              order: ["desc", "asc"],
            },
            (api) =>
              Effect.flatMap(documentIdOf(api, ref), (id) =>
                api.documents
                  .history({ path: { id } })
                  .pipe(Effect.map(({ revisions }) => revisions))
              )
          )
        )
      )
      .handle("publish", ({ payload: { id: target, ...publish } }) =>
        Effect.flatMap(documentRef(target), (ref) =>
          delegateWith(
            (api) =>
              Effect.flatMap(documentIdOf(api, ref), (id) =>
                publishDocument(api, id, publish)
              ),
            ({ document, operation }) => documentItem(document, { operation })
          )
        )
      )
);
