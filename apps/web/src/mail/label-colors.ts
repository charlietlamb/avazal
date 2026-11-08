import type { LabelColor } from "@avazal/schema/mail/ai";

interface LabelColorMeta {
  readonly fill: string;
  readonly name: string;
}

export const LABEL_COLORS: Record<LabelColor, LabelColorMeta> = {
  gray: { name: "Gray", fill: "bg-label-gray" },
  red: { name: "Red", fill: "bg-label-red" },
  orange: { name: "Orange", fill: "bg-label-orange" },
  yellow: { name: "Yellow", fill: "bg-label-yellow" },
  green: { name: "Green", fill: "bg-label-green" },
  teal: { name: "Teal", fill: "bg-label-teal" },
  blue: { name: "Blue", fill: "bg-label-blue" },
  violet: { name: "Violet", fill: "bg-label-violet" },
  pink: { name: "Pink", fill: "bg-label-pink" },
};

export const LABEL_COLOR_ORDER = [
  "violet",
  "green",
  "yellow",
  "blue",
  "pink",
  "teal",
  "orange",
  "red",
  "gray",
] as const satisfies readonly LabelColor[];

export const nextLabelColor = (
  used: readonly { readonly color: LabelColor }[]
): LabelColor =>
  LABEL_COLOR_ORDER.find((color) =>
    used.every((label) => label.color !== color)
  ) ?? "gray";
