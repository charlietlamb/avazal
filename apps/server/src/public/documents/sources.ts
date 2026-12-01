import type { ChatWorkspaceId, ConversationId } from "@avazal/schema/chat/ids";
import type {
  DocumentId,
  FileNode,
  FileNodeKind,
} from "@avazal/schema/documents/documents";
import type { PublicDocument } from "@avazal/schema/public/documents";
import { Effect } from "effect";
import type { InternalClient } from "../internal-api";
import { canvasItem, isCanvas, nodeItem } from "./item";

export interface ListScope {
  readonly account?: ChatWorkspaceId;
  readonly conversation?: ConversationId;
}

export interface NewDocument {
  readonly conversation?: ConversationId;
  readonly kind?: FileNodeKind;
  readonly markdown?: string;
  readonly name: string;
  readonly parentId?: DocumentId | null;
}

interface DocumentSource {
  readonly list: (
    api: InternalClient,
    nodes: readonly FileNode[],
    scope: ListScope
  ) => Effect.Effect<readonly PublicDocument[], unknown>;
}

const avazal: DocumentSource = {
  list: (_api, nodes) =>
    Effect.succeed(nodes.filter((node) => !isCanvas(node)).map(nodeItem)),
};

const inConversation =
  (conversation: ConversationId | undefined) =>
  (id: ConversationId | null | undefined) =>
    conversation === undefined || id === conversation;

const slack: DocumentSource = {
  list: (api, nodes, { account, conversation }) => {
    const matches = inConversation(conversation);
    const unopened =
      account === undefined
        ? Effect.succeed([])
        : Effect.map(
            api.chatSurfaces.canvases({ path: { workspaceId: account } }),
            ({ canvases }) =>
              canvases.filter(
                (entry) =>
                  entry.kind === "canvas" &&
                  entry.documentId === null &&
                  matches(entry.conversationId)
              )
          );
    return Effect.map(unopened, (entries) => [
      ...nodes
        .filter(
          (node) => isCanvas(node) && matches(node.source?.conversationId)
        )
        .map(nodeItem),
      ...entries.map(canvasItem),
    ]);
  },
};

export const documentSources = { avazal, slack } as const;

export const createDocument = (
  api: InternalClient,
  { name, kind = "file", parentId = null, markdown, conversation }: NewDocument
) =>
  Effect.gen(function* () {
    if (conversation === undefined) {
      return nodeItem(
        yield* api.documents.create({
          payload: { name, kind, parentId, markdown },
        })
      );
    }
    return canvasItem(
      yield* api.chatSurfaces.createSurface({
        path: { conversationId: conversation },
        payload: { _tag: "Canvas", title: name },
      })
    );
  });
