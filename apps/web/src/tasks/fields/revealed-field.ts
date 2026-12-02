import { createStore } from "@/lib/storage/external-store";

const revealedField = createStore<string | null>(null);

export const revealField = (fieldId: string) => revealedField.set(fieldId);

export const revealOnMount =
  (fieldId: string) => (node: HTMLElement | null) => {
    if (node === null || revealedField.get() !== fieldId) {
      return;
    }
    revealedField.set(null);
    node.scrollIntoView({ block: "nearest", inline: "nearest" });
  };
