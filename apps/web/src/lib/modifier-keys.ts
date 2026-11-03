import type { KeyboardEvent } from "react";

export interface ModifierState {
  readonly altKey: boolean;
  readonly ctrlKey: boolean;
  readonly metaKey: boolean;
  readonly shiftKey: boolean;
}

export interface KeyPress extends ModifierState {
  readonly key: string;
}

export const hasCommandModifier = (press: Omit<ModifierState, "shiftKey">) =>
  press.metaKey || press.ctrlKey || press.altKey;

export const hasModifier = (press: ModifierState) =>
  hasCommandModifier(press) || press.shiftKey;

export const isModKey = (press: Pick<ModifierState, "ctrlKey" | "metaKey">) =>
  press.metaKey || press.ctrlKey;

export const isPlainEnter = (press: KeyPress) =>
  press.key === "Enter" && !hasModifier(press);

export const submitOnModEnter = (
  event: KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>
) => {
  if (event.key === "Enter" && isModKey(event)) {
    event.preventDefault();
    event.currentTarget.form?.requestSubmit();
  }
};
