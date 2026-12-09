import type { McpResourceTemplate } from "@avazal/agent-api/mcp-resources";
import type { CallerShape } from "@avazal/ledger/api/caller";
import { operationNamed } from "@avazal/ledger/api/catalog";
import {
  entityUriTemplate,
  parseEntityUri,
} from "@avazal/ledger/schema/entity-ref";
import { Option } from "effect";

export const entityTemplates = (
  caller: CallerShape
): readonly McpResourceTemplate[] =>
  Option.match(operationNamed("entities_get"), {
    onNone: () => [],
    onSome: ({ path, scope, title }) => [
      {
        kind: "entity",
        title,
        description: "Use an entity URI returned by an Avazal tool.",
        uriTemplate: entityUriTemplate,
        path,
        enabled: scope !== null && caller.scopes.includes(scope),
        resolve: (uri) => {
          const ref = parseEntityUri(uri, caller.orgId);
          return ref === undefined ? undefined : { ref, format: "concise" };
        },
      },
    ],
  });
