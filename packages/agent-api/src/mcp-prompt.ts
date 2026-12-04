interface PromptArgument {
  readonly description: string;
  readonly name: string;
  readonly required: boolean;
}

export interface McpPrompt {
  readonly arguments: readonly PromptArgument[];
  readonly description: string;
  readonly name: string;
  readonly text: (args: Readonly<Record<string, string | undefined>>) => string;
  readonly title: string;
}
