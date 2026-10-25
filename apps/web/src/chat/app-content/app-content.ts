import type { RichText } from "@avazal/schema/chat-rich-text";

export type ButtonTone = "primary" | "danger" | "default";

interface AppButtonAction {
  readonly actionId: string;
  readonly blockId: string | null;
  readonly value: string | null;
}

export interface AppButton {
  readonly action: AppButtonAction | null;
  readonly label: string;
  readonly tone: ButtonTone;
  readonly url: string | null;
}

export interface AppField {
  readonly label: string | null;
  readonly value: RichText;
}

export type AppBlock =
  | { readonly kind: "heading"; readonly text: string }
  | { readonly kind: "text"; readonly text: RichText }
  | { readonly kind: "rich"; readonly text: RichText }
  | { readonly kind: "fields"; readonly fields: readonly AppField[] }
  | { readonly kind: "context"; readonly text: RichText }
  | {
      readonly kind: "actions";
      readonly buttons: readonly AppButton[];
      readonly hidden: number;
      readonly overflow: boolean;
    }
  | { readonly kind: "divider" }
  | { readonly kind: "image"; readonly url: string; readonly alt: string }
  | { readonly kind: "unknown"; readonly label: string };

export const firstActions = (blocks: readonly AppBlock[]) =>
  blocks.find(
    (block): block is Extract<AppBlock, { kind: "actions" }> =>
      block.kind === "actions"
  ) ?? null;

const TEXT_KINDS: ReadonlySet<AppBlock["kind"]> = new Set([
  "heading",
  "text",
  "rich",
  "fields",
  "context",
]);

export const carriesText = (blocks: readonly AppBlock[]) =>
  blocks.some((block) => TEXT_KINDS.has(block.kind));
