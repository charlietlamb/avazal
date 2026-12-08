function landingTools(integrationDocs, product) {
  const integrationTopics = Object.keys(integrationDocs);

  return [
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
      execute: () => Promise.resolve(product),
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
      execute: (input) => {
        const topic = "topic" in input ? input.topic : undefined;
        if (
          typeof topic !== "string" ||
          !Object.hasOwn(integrationDocs, topic)
        ) {
          return Promise.reject(
            new RangeError(
              `Choose a documentation topic: ${integrationTopics.join(", ")}.`
            )
          );
        }

        return Promise.resolve({
          topic,
          resources: integrationDocs[topic].map((resource) => ({
            ...resource,
          })),
        });
      },
    },
  ];
}

export function registerLandingWebMcp({ integrationDocs, product }) {
  if (
    typeof document === "undefined" ||
    typeof document.modelContext?.registerTool !== "function"
  ) {
    return;
  }

  const controller = new AbortController();
  const options = { signal: controller.signal };
  const registrations = landingTools(integrationDocs, product).map(
    async (tool) => document.modelContext.registerTool(tool, options)
  );
  const ready = Promise.allSettled(registrations);
  document.modelContext.waitForToolsUntil?.(ready);

  return () => controller.abort();
}

if (typeof customElements !== "undefined") {
  customElements.define(
    "avazal-webmcp",
    class extends HTMLElement {
      #cleanup;

      connectedCallback() {
        this.#cleanup = registerLandingWebMcp(JSON.parse(this.dataset.tools));
      }

      disconnectedCallback() {
        this.#cleanup?.();
      }
    }
  );
}
