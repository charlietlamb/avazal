import type { AgentRunId } from "@avazal/schema/agents/runs/ids";
import type { ChatWorkspaceId, ConversationId } from "@avazal/schema/chat/ids";
import {
  DocumentInvalid,
  type FileNode,
} from "@avazal/schema/documents/documents";
import { PublishDocument } from "@avazal/schema/documents/sync";
import type { PublicDocument } from "@avazal/schema/public/documents";
import { PublicApi } from "@avazal/schema/public/public-api";
import { HttpApiBuilder, HttpApiError } from "@effect/platform";
import { Effect, Schema } from "effect";
import { delegate, delegateWith } from "../delegate";
import { documentItem } from "../documents/item";
import {
  applyChange,
  checkChange,
  publishDocument,
  readDocument,
} from "../documents/operations";
import { documentIdOf, documentRef } from "../documents/ref";
import {
  isRunOutput,
  listRunOutputs,
  readRunOutput,
  saveRunOutput,
} from "../documents/run-outputs";
import { createDocument, documentSources } from "../documents/sources";
import type { InternalClient } from "../internal-api";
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

interface ListFilters extends NodeFilters {
  readonly account?: ChatWorkspaceId;
  readonly conversation?: ConversationId;
  readonly kind?: PublicDocument["kind"];
  readonly run?: AgentRunId;
  readonly source?: keyof typeof documentSources;
}

const documentsIn = (api: InternalClient, filters: ListFilters) =>
  api.documents.list().pipe(
    Effect.flatMap(({ nodes }) =>
      Effect.forEach(
        filters.source === undefined
          ? Object.values(documentSources)
          : [documentSources[filters.source]],
        (source) => source.list(api, nodes.filter(matches(filters)), filters)
      )
    ),
    Effect.map((lists) => lists.flat())
  );

const listsOutputs = ({ source, parentId, conversation, run }: ListFilters) =>
  run !== undefined ||
  (source !== "slack" && parentId === undefined && conversation === undefined);

const requirePublishKey = Schema.decodeUnknown(
  PublishDocument.pick("idempotencyKey")
);

export const PublicDocumentsLive = HttpApiBuilder.group(
  PublicApi,
  "documents",
  (handlers) =>
    handlers
      .handle("list", ({ payload }) =>
        Effect.gen(function* () {
          const outputs: readonly PublicDocument[] = listsOutputs(payload)
            ? yield* listRunOutputs(payload.run, payload.query)
            : [];
          return yield* paginate(
            "documents.list",
            payload,
            {
              key: (item: PublicDocument) => [item.updatedAt ?? "", item.id],
              order: ["desc", "asc"],
            },
            (api) =>
              Effect.map(
                payload.run === undefined
                  ? documentsIn(api, payload)
                  : Effect.succeed<readonly PublicDocument[]>([]),
                (documents) =>
                  [...documents, ...outputs].filter(
                    ({ kind }) =>
                      payload.kind === undefined || kind === payload.kind
                  )
              )
          );
        })
      )
      .handle("get", ({ payload }) =>
        Effect.gen(function* () {
          if (isRunOutput(payload.id)) {
            return yield* readRunOutput(payload.id);
          }
          const ref = yield* documentRef(payload.id);
          return yield* delegateWith(
            (api) => readDocument(api, ref, payload),
            ({ document, ...extras }) => documentItem(document, extras)
          );
        })
      )
      .handle("save", ({ payload }) => saveRunOutput(payload))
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
      .handle(
        "publish",
        ({
          headers,
          payload: { id: target, idempotencyKey: bodyKey, ...publish },
        }) =>
          Effect.gen(function* () {
            const headerKey = headers["idempotency-key"];
            if (
              headerKey !== undefined &&
              bodyKey !== undefined &&
              headerKey !== bodyKey
            ) {
              return yield* new DocumentInvalid({
                reason:
                  "Idempotency-Key header and idempotencyKey body field must match",
              });
            }
            const key = yield* requirePublishKey({
              idempotencyKey: headerKey ?? bodyKey,
            }).pipe(
              Effect.catchAll(HttpApiError.HttpApiDecodeError.refailParseError)
            );
            const ref = yield* documentRef(target);
            return yield* delegateWith(
              (api) =>
                Effect.flatMap(documentIdOf(api, ref), (id) =>
                  publishDocument(api, id, { ...publish, ...key })
                ),
              ({ document, operation }) => documentItem(document, { operation })
            );
          })
      )
);
