import type { Inline, TextStyle } from "@avazal/schema/chat/messages/rich-text";
import { unescapeMrkdwn } from "@avazal/search/text/slack";
import { domainStyle, text } from "../rich-text/rich-text-inline";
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
      return styled(unescapeMrkdwn(token.text), style);
    case "code":
      return styled(unescapeMrkdwn(token.text), { ...style, code: true });
    case "marker":
      return styled(token.char, style);
    default:
      return token satisfies never;
  }
};

const nextClosers = (tokens: readonly Token[]): readonly number[] => {
  const next: Record<Marker, number> = { "*": -1, _: -1, "~": -1 };
  const closers = new Array<number>(tokens.length).fill(-1);
  for (let at = tokens.length - 1; at >= 0; at -= 1) {
    const token = tokens[at];
    if (token?.kind === "marker") {
      closers[at] = next[token.char];
      if (token.close) {
        next[token.char] = at;
      }
    }
  }
  return closers;
};

interface Parse {
  readonly closers: readonly number[];
  readonly out: Inline[];
  readonly tokens: readonly Token[];
}

const closerOf = ({ closers, tokens }: Parse, from: number, to: number) => {
  const opener = tokens[from];
  if (opener?.kind !== "marker" || !opener.open) {
    return -1;
  }
  const next = closers[from] ?? -1;
  const closer = next === from + 1 ? (closers[next] ?? -1) : next;
  return closer < to ? closer : -1;
};

const parse = (
  state: Parse,
  from: number,
  to: number,
  style: TextStyle
): void => {
  let at = from;
  while (at < to) {
    const token = state.tokens[at];
    const closer = closerOf(state, at, to);
    if (token?.kind === "marker" && closer !== -1) {
      parse(state, at + 1, closer, {
        ...style,
        [MARKER_STYLE[token.char]]: true,
      });
      at = closer + 1;
    } else {
      if (token !== undefined) {
        state.out.push(tokenInline(token, style));
      }
      at += 1;
    }
  }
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
  const state: Parse = { closers: nextClosers(tokens), out: [], tokens };
  parse(state, 0, tokens.length, {});
  return merge(state.out);
};
