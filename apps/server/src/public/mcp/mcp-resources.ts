import type { PublicOperation } from "@avazal/schema/public/catalog";

const RESOURCE_SCHEME = "avazal";
const RESOURCE_URI = new RegExp(`^${RESOURCE_SCHEME}://([a-z-]+)/(.+)$`);

export interface McpResourceTemplate {
  readonly description: string;
  readonly kind: string;
  readonly params: readonly string[];
  readonly path: string;
  readonly title: string;
}

const paramsOf = ({ inputSchema }: PublicOperation) =>
  Object.keys(inputSchema.properties ?? {}).filter((name) =>
    inputSchema.required?.includes(name)
  );

export const resourceTemplates = (
  operations: readonly PublicOperation[]
): readonly McpResourceTemplate[] =>
  operations.flatMap((operation) =>
    operation.resource === null
      ? []
      : [
          {
            kind: operation.resource,
            params: paramsOf(operation),
            path: operation.path,
            title: operation.title,
            description: operation.description,
          },
        ]
  );

export const uriTemplateOf = (template: McpResourceTemplate) =>
  `${RESOURCE_SCHEME}://${template.kind}/${template.params
    .map((param) => `{${param}}`)
    .join("/")}`;

export const uriOf = (kind: string, ...ids: readonly string[]) =>
  `${RESOURCE_SCHEME}://${kind}/${ids.map(encodeURIComponent).join("/")}`;

export const parseUri = (
  uri: string,
  templates: readonly McpResourceTemplate[]
) => {
  const match = RESOURCE_URI.exec(uri);
  const ids = match?.[2]?.split("/") ?? [];
  const template = templates.find(
    (entry) => entry.kind === match?.[1] && entry.params.length === ids.length
  );
  return template === undefined || ids.some((id) => id === "")
    ? undefined
    : {
        template,
        args: Object.fromEntries(
          template.params.map((param, index) => [
            param,
            decodeURIComponent(ids[index] ?? ""),
          ])
        ),
      };
};
