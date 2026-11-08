import type {
  Inline,
  RichText,
  RichTextBlock,
} from "@avazal/schema/chat/messages/rich-text";
import type {
  ComposerToken,
  TokenLabels,
} from "@/chat/composer/editor/composer-tokens";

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

const tokenKey = (token: ComposerToken) => JSON.stringify(token);

const fitsAt = (lower: string, at: number, label: string) =>
  lower.startsWith(label, at) &&
  !WORD_CHAR.test(lower.charAt(at + label.length));

const bestMatch = (
  lower: string,
  at: number,
  mentionables: readonly Mentionable[]
): Mentionable | null => {
  const fits = mentionables
    .filter(
      ({ label }) => label !== "" && fitsAt(lower, at, label.toLowerCase())
    )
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

export const pasteMentions = (
  text: string,
  mentionables: readonly Mentionable[]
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

const mentionId = (token: ComposerToken) => {
  switch (token._tag) {
    case "MemberMention":
      return `member:${token.memberId}`;
    case "GroupMention":
      return `group:${token.groupId}`;
    default:
      return tokenKey(token);
  }
};

const mentionInlines = (
  inlines: readonly Inline[],
  split: (text: string) => readonly PastePiece[],
  labels: Map<string, string>
): readonly Inline[] =>
  inlines.flatMap((inline): readonly Inline[] => {
    if (inline._tag !== "Text" || inline.style?.code === true) {
      return [inline];
    }
    return split(inline.text).map((piece) => {
      if (piece._tag === "Text") {
        return { ...inline, text: piece.text };
      }
      labels.set(mentionId(piece.token), piece.label);
      return piece.token;
    });
  });

export const markupMentions = (
  content: RichText,
  split: (text: string) => readonly PastePiece[]
) => {
  const labels = new Map<string, string>();
  const blocks = content.blocks.map((block): RichTextBlock => {
    switch (block._tag) {
      case "Code":
        return block;
      case "List":
        return {
          ...block,
          items: block.items.map((item) => mentionInlines(item, split, labels)),
        };
      default:
        return {
          ...block,
          inlines: mentionInlines(block.inlines, split, labels),
        };
    }
  });
  return {
    content: { blocks },
    labelled: (base: TokenLabels): TokenLabels => ({
      ...base,
      member: (id) => labels.get(`member:${id}`) ?? base.member(id),
      group: (id) => labels.get(`group:${id}`) ?? base.group(id),
    }),
  };
};
