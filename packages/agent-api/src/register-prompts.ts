import type { Server } from "@modelcontextprotocol/sdk/server/index.js";
import {
  ErrorCode,
  GetPromptRequestSchema,
  ListPromptsRequestSchema,
  McpError,
} from "@modelcontextprotocol/sdk/types.js";
import { byName } from "./by-name";
import { missing } from "./mcp-missing";
import type { McpPrompt } from "./mcp-prompt";

export const registerPrompts = (
  server: Server,
  prompts: readonly McpPrompt[],
  mention: (text: string) => string
) => {
  const promptsByName = byName(prompts);

  server.setRequestHandler(ListPromptsRequestSchema, () => ({
    prompts: prompts.map(({ name, title, description, arguments: args }) => ({
      name,
      title,
      description,
      arguments: [...args],
    })),
  }));

  server.setRequestHandler(GetPromptRequestSchema, ({ params }) => {
    const prompt = promptsByName.get(params.name);
    if (prompt === undefined) {
      throw missing(`Prompt ${params.name}`);
    }
    const args = params.arguments ?? {};
    const absent = prompt.arguments.find(
      (arg) => arg.required && args[arg.name] === undefined
    );
    if (absent !== undefined) {
      throw new McpError(
        ErrorCode.InvalidParams,
        `Prompt ${prompt.name} needs ${absent.name}`
      );
    }
    return {
      description: prompt.description,
      messages: [
        {
          role: "user" as const,
          content: {
            type: "text" as const,
            text: mention(prompt.text(args)),
          },
        },
      ],
    };
  });
};
