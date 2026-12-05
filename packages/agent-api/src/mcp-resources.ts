import type { ApiOperation } from "./api-operation";

const RESOURCE_SCHEME = "avazal";
const RESOURCE_URI = new RegExp(`^${RESOURCE_SCHEME}://([a-z-]+)/(.+)$`);

interface ResourceTemplate {
  readonly description: string;
  readonly kind: string;
  readonly path: string;
  readonly title: string;
}

interface PositionalResourceTemplate extends ResourceTemplate {
  readonly params: readonly string[];
}

interface ScopedResourceTemplate extends ResourceTemplate {
  readonly enabled: boolean;
  readonly resolve: (uri: string) => Record<string, unknown> | undefined;
  readonly uriTemplate: string;
}

export type McpResourceTemplate =
  | PositionalResourceTemplate
  | ScopedResourceTemplate;

export const isScopedTemplate = (
  template: McpResourceTemplate
): template is ScopedResourceTemplate => "uriTemplate" in template;

const paramsOf = ({ inputSchema }: ApiOperation<unknown>) =>
  Object.keys(inputSchema.properties ?? {}).filter((name) =>
    inputSchema.required?.includes(name)
  );

export const resourceTemplates = (
  operations: readonly ApiOperation<unknown>[]
): readonly PositionalResourceTemplate[] =>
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
  isScopedTemplate(template)
    ? template.uriTemplate
    : `${RESOURCE_SCHEME}://${template.kind}/${template.params
        .map((param) => `{${param}}`)
        .join("/")}`;

export const uriOf = (kind: string, ...ids: readonly string[]) =>
  `${RESOURCE_SCHEME}://${kind}/${ids.map(encodeURIComponent).join("/")}`;

export const parseUri = (
  uri: string,
  templates: readonly McpResourceTemplate[]
) => {
  for (const template of templates) {
    if (isScopedTemplate(template) && template.enabled) {
      const args = template.resolve(uri);
      if (args !== undefined) {
        return { template, args };
      }
    }
  }
  const match = RESOURCE_URI.exec(uri);
  const ids = match?.[2]?.split("/") ?? [];
  const template = templates.find(
    (entry): entry is PositionalResourceTemplate =>
      !isScopedTemplate(entry) &&
      entry.kind === match?.[1] &&
      entry.params.length === ids.length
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
