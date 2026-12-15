import { type ClassValue, clsx } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

const merge = extendTailwindMerge({
  extend: {
    theme: {
      container: ["toast"],
      ease: ["sheet"],
      font: ["display"],
      "font-weight": ["book", "strong"],
      radius: [
        "2xs",
        "xs",
        "tile",
        "item",
        "compact",
        "control",
        "pane",
        "panel",
        "palette",
      ],
      shadow: [
        "floating",
        "line",
        "hairline",
        "popup",
        "dialog",
        "rule",
        "showcase",
        "sidebar-border",
        "sidebar-accent",
        "dropdown",
        "palette",
        "tooltip",
        "toast",
        "key",
      ],
      spacing: ["hairline"],
      text: [
        "badge",
        "5xs",
        "4xs",
        "3xs",
        "2xs",
        "label",
        "title",
        "message",
        "lead",
        "subject",
        "heading",
        "jumbo",
        "monogram",
        "display-sm",
        "display",
        "display-lg",
        "display-xl",
      ],
      tracking: [
        "control",
        "title",
        "heading",
        "display-sm",
        "display",
        "display-xl",
      ],
    },
    classGroups: {
      "border-w": [{ border: ["thin", "medium", "control"] }],
      "border-w-t": [{ "border-t": ["thin"] }],
      "border-w-b": [{ "border-b": ["thin"] }],
    },
  },
});

export function cn(...inputs: ClassValue[]) {
  return merge(clsx(inputs));
}

export const SPIN = "animate-spin motion-reduce:animate-none";
