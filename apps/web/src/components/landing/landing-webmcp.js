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
            new Error(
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

function registerTool(context, tool, signal) {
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

export function registerLandingWebMcp({ integrationDocs, product }) {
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
  for (const tool of landingTools(integrationDocs, product)) {
    registerTool(context, tool, controller.signal);
  }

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
