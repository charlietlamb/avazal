import { hasModifier, type ModifierState } from "@/lib/modifier-keys";

export const isPlainClick = (
  event: ModifierState & { readonly button: number }
) => event.button === 0 && !hasModifier(event);
