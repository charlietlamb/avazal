import type { Server } from "@modelcontextprotocol/sdk/server/index.js";
import {
  ListResourcesRequestSchema,
  ListResourceTemplatesRequestSchema,
  ReadResourceRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";
import { missing } from "./mcp-missing";
import {
  type McpResourceTemplate,
  parseUri,
  uriTemplateOf,
} from "./mcp-resources";
import type { Rpc } from "./rpc";
import { readJson, rpcFailure } from "./rpc-response";

export const JSON_MIME = "application/json";

export interface ListedResources {
  readonly nextCursor?: string;
  readonly resources: readonly {
    readonly mimeType: string;
    readonly name: string;
    readonly uri: string;
  }[];
}

export type ResourceLister = (
  cursor: string | undefined
) => Promise<ListedResources>;

export const noResources: ResourceLister = () =>
  Promise.resolve({ resources: [] });

export interface ResourceOptions {
  readonly listResources: ResourceLister;
  readonly mention: (text: string) => string;
  readonly rpc: Rpc;
  readonly templates: readonly McpResourceTemplate[];
}

export const registerResources = (
  server: Server,
  { listResources, mention, rpc, templates }: ResourceOptions
) => {
  server.setRequestHandler(ListResourceTemplatesRequestSchema, () => ({
    resourceTemplates: templates.map((template) => ({
      uriTemplate: uriTemplateOf(template),
      name: template.kind,
      title: template.title,
      description: mention(template.description),
      mimeType: JSON_MIME,
    })),
  }));

  server.setRequestHandler(ListResourcesRequestSchema, async ({ params }) => {
    const listed = await listResources(params?.cursor);
    return { ...listed, resources: [...listed.resources] };
  });

  server.setRequestHandler(ReadResourceRequestSchema, async ({ params }) => {
    const target = parseUri(params.uri, templates);
    if (target === undefined) {
      throw missing(`Resource ${params.uri}`);
    }
    const response = await rpc(target.template.path, target.args);
    if (!response.ok) {
      throw await rpcFailure(response);
    }
    const { text } = await readJson(response);
    return { contents: [{ uri: params.uri, mimeType: JSON_MIME, text }] };
  });
};
