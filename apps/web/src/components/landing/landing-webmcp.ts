import {
  DOCS_ORIGIN,
  MCP_GUIDE_URL,
  OPENAPI_URL,
  PRODUCT_DESCRIPTION,
  PRODUCT_TITLE,
  SITE_ORIGIN,
} from "@/lib/site/public-site";

const docsPage = (path: string) => new URL(path, DOCS_ORIGIN).href;

const integrationDocs = {
  api: [
    {
      title: "API reference",
      url: docsPage("/api-reference/overview"),
    },
    { title: "Quickstart", url: docsPage("/quickstart") },
    { title: "OpenAPI specification", url: OPENAPI_URL },
  ],
  authentication: [
    {
      title: "Authentication and scopes",
      url: docsPage("/authentication"),
    },
  ],
  cli: [{ title: "CLI quickstart", url: docsPage("/cli") }],
  mcp: [
    { title: "Connect an agent", url: MCP_GUIDE_URL },
    { title: "MCP tool catalogue", url: docsPage("/mcp-tools") },
  ],
} as const;

const integrationTopics = Object.keys(integrationDocs);

const landingTools = [
  {
    name: "get_avazal_product_info",
    description:
      "Explain what Avazal is, who it is for, and where to learn more or download the macOS app.",
    annotations: { readOnlyHint: true },
    inputSchema: {
      type: "object",
      properties: {},
      additionalProperties: false,
    },
    execute: () =>
      Promise.resolve({
        name: "Avazal",
        title: PRODUCT_TITLE,
        description: PRODUCT_DESCRIPTION,
        website: SITE_ORIGIN,
        overview: docsPage("/introduction"),
        macDownload: new URL("/download", SITE_ORIGIN).href,
      }),
  },
  {
    name: "find_avazal_integration_docs",
    description: "Find official documentation for connecting to Avazal.",
    annotations: { readOnlyHint: true },
    inputSchema: {
      type: "object",
      properties: {
        topic: {
          type: "string",
          enum: integrationTopics,
          description: "The integration or authentication topic to look up.",
        },
      },
      required: ["topic"],
      additionalProperties: false,
    },
    execute: (input: object) => {
      const topic = "topic" in input ? input.topic : undefined;
      if (typeof topic !== "string" || !Object.hasOwn(integrationDocs, topic)) {
        return Promise.reject(
          new Error(
            `Choose a documentation topic: ${integrationTopics.join(", ")}.`
          )
        );
      }

      return Promise.resolve({
        topic,
        resources: integrationDocs[topic as keyof typeof integrationDocs].map(
          (resource) => ({ ...resource })
        ),
      });
    },
  },
];

interface ModelContext {
  registerTool(
    tool: (typeof landingTools)[number],
    options: { signal: AbortSignal }
  ): Promise<undefined> | undefined;
  unregisterTool?(name: string): void;
}

declare global {
  interface Document {
    readonly modelContext?: ModelContext;
  }

  interface Navigator {
    readonly modelContext?: ModelContext;
  }
}

function registerTool(
  context: ModelContext,
  tool: (typeof landingTools)[number],
  signal: AbortSignal
) {
  try {
    const options = { signal };
    const registration =
      document.modelContext === context
        ? document.modelContext.registerTool(tool, options)
        : navigator.modelContext?.registerTool(tool, options);
    if (registration) {
      registration.catch(() => undefined);
    } else if (typeof context.unregisterTool === "function") {
      signal.addEventListener(
        "abort",
        () => {
          try {
            context.unregisterTool?.(tool.name);
          } catch {
            return;
          }
        },
        { once: true }
      );
    }
  } catch {
    return;
  }
}

export function registerLandingWebMcp() {
  if (typeof document === "undefined") {
    return;
  }

  const context =
    typeof document.modelContext?.registerTool === "function"
      ? document.modelContext
      : globalThis.navigator?.modelContext;
  if (typeof context?.registerTool !== "function") {
    return;
  }

  const controller = new AbortController();
  for (const tool of landingTools) {
    registerTool(context, tool, controller.signal);
  }

  return () => controller.abort();
}
