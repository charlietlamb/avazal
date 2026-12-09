export type Arm = "before" | "after";

export type Kind = "replies" | "pushes" | "triggers";

export interface Score {
  readonly chars: number;
  readonly expected: number;
  readonly id: string;
  readonly lines: number;
  readonly linked: number;
  readonly messages: number;
  readonly noise: Readonly<Record<string, number>>;
  readonly text?: string;
  readonly voice?: number;
}

export type Sections = Partial<Record<Kind, readonly Score[]>>;

export interface ToolCall {
  readonly input: Record<string, unknown>;
  readonly name: string;
  readonly result: unknown;
}

export interface ReplyCase {
  readonly calls: readonly ToolCall[];
  readonly id: string;
  readonly question: string;
  readonly requiredLinks: readonly string[];
}
