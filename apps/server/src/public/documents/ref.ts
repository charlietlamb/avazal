import type { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import { DocumentId } from "@avazal/schema/documents/documents";
import { Effect, Schema } from "effect";
import type { InternalClient } from "../internal-api";
import { expectPrefix, targetOf } from "../target";

export type DocumentRef =
  | { readonly _tag: "Document"; readonly id: DocumentId }
  | {
      readonly _tag: "Canvas";
      readonly conversationId: ConversationId;
      readonly fileId: ExternalId;
    };

const TAKES =
  "a doc_ id from documents_list or a Slack canvas as chcv_…/<file>";

export const documentRef = (id: string) =>
  Effect.flatMap(targetOf(id), (target) =>
    target._tag === "ChatFile"
      ? Effect.succeed<DocumentRef>({
          _tag: "Canvas",
          conversationId: target.conversationId,
          fileId: target.fileId,
        })
      : Effect.map(
          expectPrefix(id, ["doc"], TAKES),
          (): DocumentRef => ({
            _tag: "Document",
            id: Schema.decodeUnknownSync(DocumentId)(id),
          })
        )
  );
/* Opening a canvas brings it into Avazal's documents, as opening it in the app does. */
export const openDocument = (api: InternalClient, ref: DocumentRef) =>
  ref._tag === "Canvas"
    ? api.documents.connectSlack({
        payload: { conversationId: ref.conversationId, fileId: ref.fileId },
      })
    : api.documents.read({ path: { id: ref.id } });

export const documentIdOf = (api: InternalClient, ref: DocumentRef) =>
  ref._tag === "Document"
    ? Effect.succeed(ref.id)
    : Effect.map(openDocument(api, ref), ({ node }) => node.id);
