export type ToolArgs = Readonly<Record<string, unknown>>;

export interface Toolset {
  readonly call: (name: string, args: ToolArgs) => Promise<unknown>;
  readonly list: () => readonly object[];
  readonly mention: (text: string) => string;
}
