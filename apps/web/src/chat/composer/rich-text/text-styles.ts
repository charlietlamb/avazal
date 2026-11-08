import type { TextStyle } from "@avazal/schema/chat/messages/rich-text";

export type StyleKey = keyof TextStyle;

const STYLE_KEYS: readonly StyleKey[] = [
  "bold",
  "italic",
  "strike",
  "underline",
  "code",
];

export const STYLE_TAG: Readonly<Record<StyleKey, string>> = {
  bold: "b",
  italic: "i",
  strike: "s",
  underline: "u",
  code: "code",
};

const TAG_STYLE: Readonly<Record<string, StyleKey>> = {
  B: "bold",
  STRONG: "bold",
  I: "italic",
  EM: "italic",
  S: "strike",
  STRIKE: "strike",
  DEL: "strike",
  U: "underline",
  CODE: "code",
};

export const styleOfTag = (tagName: string): StyleKey | null =>
  TAG_STYLE[tagName.toUpperCase()] ?? null;

export const activeKeys = (style: TextStyle | undefined) =>
  STYLE_KEYS.filter((key) => style?.[key] === true);

export const sameStyle = (
  left: TextStyle | undefined,
  right: TextStyle | undefined
) => activeKeys(left).join() === activeKeys(right).join();

export const styleField = (style: TextStyle): { readonly style?: TextStyle } =>
  activeKeys(style).length === 0 ? {} : { style };
