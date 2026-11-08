import { hasModifier, type ModifierState } from "@/lib/input/modifier-keys";

export type PlainClickEvent = ModifierState & {
  readonly button: number;
  readonly target: EventTarget | null;
};

export const isPlainClick = (
  event: ModifierState & { readonly button: number }
) => event.button === 0 && !hasModifier(event);

export const closestAt = <T extends Element>(
  target: EventTarget | null,
  selector: string
): T | null => {
  const element = target as Partial<Element> | null;
  return typeof element?.closest === "function"
    ? element.closest<T>(selector)
    : null;
};
