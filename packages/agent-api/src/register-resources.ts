import type { Server } from "@modelcontextprotocol/sdk/server/index.js";
import {
  ErrorCode,
  ListResourcesRequestSchema,
  ListResourceTemplatesRequestSchema,
  McpError,
  ReadResourceRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";
import { missing } from "./mcp-missing";
import {
  isScopedTemplate,
  type McpResourceTemplate,
  parseUri,
  uriTemplateOf,
} from "./mcp-resources";
import type { Rpc } from "./rpc";
import { readJson, rpcFailure } from "./rpc-response";

export const JSON_MIME = "application/json";

const resourceNotFound = () => new McpError(-32_002, "Resource not found");

const scopedResourceFailure = ({ status }: Response) =>
  status === 400 || status === 403 || status === 404
    ? resourceNotFound()
    : new McpError(ErrorCode.InternalError, "Resource unavailable");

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
    resourceTemplates: templates
      .filter((template) => !isScopedTemplate(template) || template.enabled)
      .map((template) => ({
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
      throw templates.some(isScopedTemplate)
        ? resourceNotFound()
        : missing(`Resource ${params.uri}`);
    }
    const response = await rpc(target.template.path, target.args);
    if (!response.ok) {
      throw isScopedTemplate(target.template)
        ? scopedResourceFailure(response)
        : await rpcFailure(response);
    }
    const { text } = await readJson(response);
    return { contents: [{ uri: params.uri, mimeType: JSON_MIME, text }] };
  });
};
