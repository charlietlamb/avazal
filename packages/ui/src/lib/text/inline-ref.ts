import { FOCUS_RING } from "@avazal/ui/lib/keyboard/focus";

export const INLINE_REF = `inline-flex h-[1.3em] max-w-[min(100%,20rem)] items-center gap-1 whitespace-nowrap rounded-tile bg-chip px-1.25 align-baseline font-medium text-ink-menu leading-[1.3em] outline-none transition-colors hover:bg-alpha-8 data-popup-open:bg-alpha-8 ${FOCUS_RING}`;

export const INLINE_REF_ICON =
  "-ml-px flex size-[0.93em] shrink-0 items-center justify-center font-normal text-icon *:size-full";

export const INLINE_REF_LABEL = "min-w-0 truncate";

export const INLINE_REF_DETAIL = "min-w-0 truncate font-normal text-ink-subtle";

export const inlineRefChildren = (
  doc: Document,
  icon: string | null,
  label: string
): readonly (Node | string)[] => {
  if (icon === null) {
    return [label];
  }
  const glyph = doc.createElement("span");
  glyph.className = INLINE_REF_ICON;
  glyph.setAttribute("aria-hidden", "true");
  glyph.textContent = icon;
  return [glyph, label];
};

export const inlineRefHtml = (
  escapeText: (text: string) => string,
  icon: string | null,
  label: string
) =>
  icon === null
    ? escapeText(label)
    : `<span class="${INLINE_REF_ICON}" aria-hidden="true">${escapeText(icon)}</span>${escapeText(label)}`;
