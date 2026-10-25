import type {
  Inline,
  RichText,
  RichTextBlock,
} from "@avazal/schema/chat-rich-text";
import type {
  ChatDraft,
  DraftKey,
  DraftsPage,
} from "@avazal/schema/chat-saved";

export const DRAFT_SAVE_DELAY_MS = 800;

export type DraftDecision =
  | { readonly kind: "save"; readonly content: RichText }
  | { readonly kind: "delete" }
  | { readonly kind: "skip" };

const SKIP: DraftDecision = { kind: "skip" };

const inlinesOf = (block: RichTextBlock): readonly Inline[] =>
  block._tag === "List" ? block.items.flat() : block.inlines;

const blankInline = (inline: Inline) =>
  inline._tag === "Text" && inline.text.trim() === "";

export const isBlankContent = (content: RichText) =>
  content.blocks.every((block) => inlinesOf(block).every(blankInline));

const sameContent = (left: RichText, right: RichText) =>
  JSON.stringify(left) === JSON.stringify(right);

export const decideDraft = (
  saved: RichText | null,
  current: RichText
): DraftDecision => {
  if (isBlankContent(current)) {
    return saved === null ? SKIP : { kind: "delete" };
  }
  if (saved !== null && sameContent(saved, current)) {
    return SKIP;
  }
  return { kind: "save", content: current };
};

const sameKey = (left: DraftKey, right: DraftKey) =>
  left.conversationId === right.conversationId &&
  left.threadRootId === right.threadRootId;

export const draftFor = (page: DraftsPage | undefined, key: DraftKey) =>
  page?.drafts.find((draft) => sameKey(draft, key));

export const withDraft = (page: DraftsPage, draft: ChatDraft): DraftsPage => ({
  drafts: [draft, ...page.drafts.filter((entry) => !sameKey(entry, draft))],
});

export const withoutDraft = (page: DraftsPage, key: DraftKey): DraftsPage => ({
  drafts: page.drafts.filter((entry) => !sameKey(entry, key)),
});
