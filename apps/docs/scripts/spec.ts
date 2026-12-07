import { publicOperations } from "@avazal/ledger/api/catalog";
import { LEDGER_API_URL } from "@avazal/ledger/api/endpoints";
import { LedgerApi } from "@avazal/ledger/api/ledger-api";
import { OpenApi } from "@effect/platform";

interface Operation {
  readonly description: string;
  readonly summary: string;
}

interface Tag {
  readonly name: string;
}

const SIDEBAR_TITLES: Readonly<Record<string, string>> = {
  "/v1/events.tail": "Tail events",
  "/v1/entities.get": "Get an entity",
  "/v1/people.suggestions": "List suggestions",
  "/v1/people.link": "Link an actor",
  "/v1/people.unlink": "Unlink an actor",
  "/v1/settings.get": "Get settings",
  "/v1/sources.rotateSecret": "Rotate a secret",
  "/v1/targets.list": "List targets",
  "/v1/targets.set": "Choose targets",
};

const CODE_SPAN = /(`[^`]*`)/;
const MDX_SYNTAX = /[<>{}]/g;
const mdxText = (markdown: string) =>
  markdown
    .split(CODE_SPAN)
    .map((part, index) =>
      index % 2 === 0 ? part.replace(MDX_SYNTAX, "\\$&") : part
    )
    .join("");

const withReferencePages = (
  spec: OpenApi.OpenAPISpec,
  bearerPaths: ReadonlySet<string>
) => ({
  ...spec,
  components: {
    ...spec.components,
    securitySchemes: {
      ...spec.components.securitySchemes,
      bearerAuth: { type: "http", scheme: "bearer" },
    },
  },
  tags: (spec.tags as readonly Tag[]).map((tag) => ({
    ...tag,
    "x-group": tag.name.charAt(0).toUpperCase() + tag.name.slice(1),
  })),
  paths: Object.fromEntries(
    Object.entries(spec.paths).map(([path, item]) => [
      path,
      Object.fromEntries(
        Object.entries(item).map(([method, value]) => {
          const operation = value as Operation;
          return [
            method,
            {
              ...operation,
              ...(bearerPaths.has(path) && { security: [{ bearerAuth: [] }] }),
              "x-mint": {
                metadata: {
                  title: operation.summary,
                  sidebarTitle: SIDEBAR_TITLES[path] ?? operation.summary,
                  description: "",
                },
                content: mdxText(operation.description),
              },
            },
          ];
        })
      ),
    ])
  ),
});

export const ledgerSpecOf = () => ({
  ...withReferencePages(
    OpenApi.fromApi(LedgerApi),
    new Set(
      publicOperations()
        .filter(({ personOnly }) => !personOnly)
        .map(({ path }) => path)
    )
  ),
  servers: [{ url: LEDGER_API_URL, description: "Avazal" }],
});
