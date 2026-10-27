import type { AppBlock } from "@/chat/app-content/app-content";

export type BlockKind = AppBlock["kind"];

export interface BlockProps<K extends BlockKind> {
  readonly block: Extract<AppBlock, { kind: K }>;
  readonly id: string;
}
