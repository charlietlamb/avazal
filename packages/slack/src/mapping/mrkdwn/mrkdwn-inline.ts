import type { Inline, TextStyle } from "@avazal/schema/chat/messages/rich-text";
import { domainStyle, text } from "../rich-text/rich-text-inline";
import { decodeEntities } from "./mrkdwn-angle";
import {
  MARKER_STYLE,
  type Marker,
  type Token,
  tokenize,
} from "./mrkdwn-tokens";

const styled = (value: string, style: TextStyle) =>
  text(value, domainStyle(style));

const WRAPPED_LABEL = /^([*_~])(\S(?:.*\S)?)\1$/;

const styledInline = (inline: Inline, style: TextStyle): Inline => {
  if (inline._tag !== "Link") {
    return inline;
  }
  const [, marker, label] = WRAPPED_LABEL.exec(inline.text ?? "") ?? [];
  const labelStyle =
    marker === undefined || label === undefined
      ? style
      : { ...style, [MARKER_STYLE[marker as Marker]]: true };
  const linkStyle = domainStyle(labelStyle);
  return {
    ...inline,
    ...(label === undefined ? {} : { text: label }),
    ...(linkStyle === undefined ? {} : { style: linkStyle }),
  };
};

const tokenInline = (token: Token, style: TextStyle): Inline => {
  switch (token.kind) {
    case "inline":
      return styledInline(token.inline, style);
    case "text":
      return styled(decodeEntities(token.text), style);
    case "code":
      return styled(decodeEntities(token.text), { ...style, code: true });
    case "marker":
      return styled(token.char, style);
    default:
      return token satisfies never;
  }
};

const closerOf = (tokens: readonly Token[], from: number, to: number) => {
  const opener = tokens[from];
  if (opener?.kind !== "marker" || !opener.open) {
    return -1;
  }
  return tokens.findIndex(
    (token, index) =>
      index > from + 1 &&
      index < to &&
      token.kind === "marker" &&
      token.char === opener.char &&
      token.close
  );
};

const parse = (
  tokens: readonly Token[],
  from: number,
  to: number,
  style: TextStyle
): readonly Inline[] => {
  const out: Inline[] = [];
  let at = from;
  while (at < to) {
    const token = tokens[at];
    const closer = closerOf(tokens, at, to);
    if (token?.kind === "marker" && closer !== -1) {
      const inner = { ...style, [MARKER_STYLE[token.char]]: true };
      out.push(...parse(tokens, at + 1, closer, inner));
      at = closer + 1;
    } else {
      if (token !== undefined) {
        out.push(tokenInline(token, style));
      }
      at += 1;
    }
  }
  return out;
};

const sameStyle = (left?: TextStyle, right?: TextStyle) =>
  JSON.stringify(left ?? {}) === JSON.stringify(right ?? {});

const merge = (inlines: readonly Inline[]): readonly Inline[] =>
  inlines.reduce<Inline[]>((out, inline) => {
    const last = out.at(-1);
    if (
      last?._tag === "Text" &&
      inline._tag === "Text" &&
      sameStyle(last.style, inline.style)
    ) {
      out[out.length - 1] = text(last.text + inline.text, last.style);
    } else {
      out.push(inline);
    }
    return out;
  }, []);

export const mrkdwnInlines = (source: string): readonly Inline[] => {
  const tokens = tokenize(source);
  return merge(parse(tokens, 0, tokens.length, {}));
};
