import { type ClassValue, clsx } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

const merge = extendTailwindMerge({
  extend: { classGroups: { "font-size": [{ text: ["2xs", "3xs", "label"] }] } },
});

export function cn(...inputs: ClassValue[]) {
  return merge(clsx(inputs));
}

export const SPIN = "animate-spin motion-reduce:animate-none";
