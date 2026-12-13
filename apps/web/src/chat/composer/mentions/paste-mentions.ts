import type {
  Inline,
  RichText,
  RichTextBlock,
} from "@avazal/schema/chat/messages/rich-text";
import type { ComposerToken } from "@/chat/composer/editor/composer-tokens";

export interface Mentionable {
  readonly label: string;
  readonly priority: number;
  readonly token: ComposerToken;
}

export type PastePiece =
  | { readonly _tag: "Text"; readonly text: string }
  | {
      readonly _tag: "Mention";
      readonly label: string;
      readonly token: ComposerToken;
    };

const OPENS_MENTION = /^$|[\s(]/;
const WORD_CHAR = /[\p{L}\p{N}_]/u;

const mentionKey = (text: string, at: number) => {
  let end = at;
  while (WORD_CHAR.test(text.charAt(end))) {
    end++;
  }
  return end === at ? text.charAt(at) : text.slice(at, end);
};

const tokenKey = (token: ComposerToken) => JSON.stringify(token);

interface Indexed {
  readonly lower: string;
  readonly mentionable: Mentionable;
}

type MentionIndex = ReadonlyMap<string, readonly Indexed[]>;

const indexMentionables = (mentionables: readonly Mentionable[]) => {
  const index = new Map<string, Indexed[]>();
  for (const mentionable of mentionables) {
    const lower = mentionable.label.toLowerCase();
    const key = mentionKey(lower, 0);
    if (key === "") {
      continue;
    }
    const bucket = index.get(key) ?? [];
    bucket.push({ lower, mentionable });
    index.set(key, bucket);
  }
  return index;
};

const fitsAt = (lower: string, at: number, label: string) =>
  lower.startsWith(label, at) &&
  !WORD_CHAR.test(lower.charAt(at + label.length));

const bestMatch = (
  lower: string,
  at: number,
  index: MentionIndex
): Mentionable | null => {
  const fits = (index.get(mentionKey(lower, at)) ?? [])
    .filter((entry) => fitsAt(lower, at, entry.lower))
    .map((entry) => entry.mentionable)
    .toSorted(
      (left, right) =>
        right.label.length - left.label.length || left.priority - right.priority
    );
  const [best] = fits;
  if (best === undefined) {
    return null;
  }
  const rivals = fits.filter(
    (fit) =>
      fit.label.length === best.label.length &&
      fit.priority === best.priority &&
      tokenKey(fit.token) !== tokenKey(best.token)
  );
  return rivals.length === 0 ? best : null;
};

const splitMentions = (
  text: string,
  mentionables: MentionIndex
): readonly PastePiece[] => {
  const lower = text.toLowerCase();
  const pieces: PastePiece[] = [];
  let plainFrom = 0;
  let index = text.indexOf("@");
  while (index !== -1) {
    const match = OPENS_MENTION.test(text.charAt(index - 1))
      ? bestMatch(lower, index + 1, mentionables)
      : null;
    if (match === null) {
      index = text.indexOf("@", index + 1);
      continue;
    }
    if (index > plainFrom) {
      pieces.push({ _tag: "Text", text: text.slice(plainFrom, index) });
    }
    pieces.push({ _tag: "Mention", label: match.label, token: match.token });
    plainFrom = index + 1 + match.label.length;
    index = text.indexOf("@", plainFrom);
  }
  if (plainFrom < text.length) {
    pieces.push({ _tag: "Text", text: text.slice(plainFrom) });
  }
  return pieces;
};

export const mentionMatcher = (mentionables: readonly Mentionable[]) => {
  const index = indexMentionables(mentionables);
  return (text: string) => splitMentions(text, index);
};

export const pasteMentions = (
  text: string,
  mentionables: readonly Mentionable[]
): readonly PastePiece[] => mentionMatcher(mentionables)(text);

const mentionInlines = (
  inlines: readonly Inline[],
  split: (text: string) => readonly PastePiece[]
): readonly Inline[] =>
  inlines.flatMap((inline): readonly Inline[] => {
    if (inline._tag !== "Text" || inline.style?.code === true) {
      return [inline];
    }
    return split(inline.text).map((piece) =>
      piece._tag === "Text" ? { ...inline, text: piece.text } : piece.token
    );
  });

export const markupMentions = (
  content: RichText,
  split: (text: string) => readonly PastePiece[]
): RichText => ({
  blocks: content.blocks.map((block): RichTextBlock => {
    switch (block._tag) {
      case "Code":
        return block;
      case "List":
        return {
          ...block,
          items: block.items.map((item) => mentionInlines(item, split)),
        };
      default:
        return { ...block, inlines: mentionInlines(block.inlines, split) };
    }
  }),
});
