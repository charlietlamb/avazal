import { uriOf } from "@avazal/agent-api/mcp-resources";
import {
  JSON_MIME,
  type ResourceLister,
} from "@avazal/agent-api/register-resources";
import type { Rpc } from "@avazal/agent-api/rpc";
import { rpcFailure } from "@avazal/agent-api/rpc-response";
import { PublicDocument } from "@avazal/schema/public/documents";
import { operationPath } from "@avazal/schema/public/endpoints";
import { Page } from "@avazal/schema/public/page";
import { Schema } from "effect";

const decodeDocumentPage = Schema.decodeUnknownPromise(Page(PublicDocument));

export const listDocumentResources =
  (rpc: Rpc): ResourceLister =>
  async (cursor) => {
    const response = await rpc(operationPath("documents.list"), { cursor });
    if (!response.ok) {
      throw await rpcFailure(response);
    }
    const page = await decodeDocumentPage(await response.json());
    return {
      resources: page.items.map((node) => ({
        uri: uriOf("documents", node.id),
        name: node.title,
        mimeType: JSON_MIME,
      })),
      ...(page.nextCursor === null ? {} : { nextCursor: page.nextCursor }),
    };
  };
