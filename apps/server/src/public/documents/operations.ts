import type {
  Document,
  DocumentId,
  DocumentRevisionId,
} from "@avazal/schema/documents/documents";
import type {
  DocumentBodyWrite,
  DocumentOperation,
} from "@avazal/schema/documents/sync";
import { Effect } from "effect";
import type { InternalClient } from "../internal-api";
import { unsupported } from "../target";
import { type DocumentContext, foldersOf } from "./item";
import { type DocumentRef, openDocument } from "./ref";

export interface ReadRequest {
  readonly context?: boolean;
  readonly operationId?: DocumentOperation["id"];
  readonly refresh?: boolean;
  readonly revisionId?: DocumentRevisionId;
}

export interface Change {
  readonly expectedGeneration?: number;
  readonly expectedRevisionId?: DocumentRevisionId;
  readonly expectedVersion?: number;
  readonly markdown?: string;
  readonly name?: string;
  readonly parentId?: DocumentId | null;
  readonly resolve?: boolean;
  readonly restore?: DocumentRevisionId;
}

const contextOf = (
  api: InternalClient,
  document: Document
): Effect.Effect<DocumentContext, unknown> =>
  Effect.all(
    {
      list: api.documents.list(),
      workItems: api.workDocuments.backlinks({
        path: { documentId: document.node.id },
      }),
    },
    { concurrency: "unbounded" }
  ).pipe(
    Effect.map(({ list, workItems }) => ({
      folders: foldersOf(list.nodes, document.node),
      workItems,
    }))
  );

export const readDocument = (
  api: InternalClient,
  ref: DocumentRef,
  { context, operationId, refresh, revisionId }: ReadRequest
) =>
  Effect.gen(function* () {
    const opened = yield* openDocument(api, ref);
    const { id } = opened.node;
    const document =
      refresh === true
        ? yield* api.documents.refresh({ path: { id } })
        : opened;
    return {
      document,
      revision:
        revisionId === undefined
          ? undefined
          : yield* api.documents.revision({ path: { id, revisionId } }).pipe(
              Effect.map(({ revision, markdown }) => ({
                id: revision.id,
                markdown,
              }))
            ),
      operation:
        operationId === undefined
          ? null
          : yield* api.documents.operation({ path: { id, operationId } }),
      context: context === true ? yield* contextOf(api, document) : undefined,
    };
  });

export const checkChange = (change: Change) => {
  const moves = change.name !== undefined || change.parentId !== undefined;
  if (
    !(moves || change.markdown !== undefined || change.restore !== undefined)
  ) {
    return unsupported("Pass markdown, name, parentId or restore.");
  }
  if (moves && change.expectedVersion === undefined) {
    return unsupported("Renaming or moving needs expectedVersion.");
  }
  if (
    (change.markdown !== undefined || change.restore !== undefined) &&
    change.expectedRevisionId === undefined
  ) {
    return unsupported("Changing content needs expectedRevisionId.");
  }
  return change.resolve === true && change.markdown === undefined
    ? unsupported("resolve needs the merged markdown.")
    : Effect.void;
};

export const applyChange = (
  api: InternalClient,
  id: DocumentId,
  change: Change
) =>
  Effect.gen(function* () {
    const path = { id };
    const { node, source } = yield* api.documents.read({ path });
    const {
      expectedRevisionId,
      expectedGeneration = 0,
      expectedVersion,
      markdown,
      name,
      parentId,
      restore,
      resolve,
    } = change;
    if (expectedVersion !== undefined) {
      yield* api.documents.move({
        path,
        payload: {
          name: name ?? node.name,
          parentId: parentId === undefined ? node.parentId : parentId,
          expectedVersion,
        },
      });
    }
    if (expectedRevisionId !== undefined && restore !== undefined) {
      yield* api.documents.restore({
        path,
        payload: {
          revisionId: restore,
          expectedRevisionId,
          expectedGeneration,
        },
      });
    }
    if (expectedRevisionId !== undefined && markdown !== undefined) {
      const payload = {
        baseRevisionId: expectedRevisionId,
        expectedGeneration,
        markdown,
      };
      if (source === null) {
        yield* api.documents.save({
          path,
          payload: { expectedRevisionId, markdown },
        });
      } else if (resolve === true) {
        yield* api.documents.resolveDraft({ path, payload });
      } else {
        yield* api.documents.saveDraft({ path, payload });
      }
    }
    return yield* api.documents.read({ path });
  });

export const publishDocument = (
  api: InternalClient,
  id: DocumentId,
  payload: {
    readonly bodyWrite?: DocumentBodyWrite;
    readonly expectedGeneration: number;
    readonly idempotencyKey: string;
  }
) =>
  Effect.gen(function* () {
    const operation = yield* api.documents.publish({
      path: { id },
      payload: {
        ...payload,
        bodyWrite: payload.bodyWrite ?? "replace-document",
      },
    });
    return { operation, document: yield* api.documents.read({ path: { id } }) };
  });
