import type { RichText } from "@avazal/schema/chat/messages/rich-text";
import { isBlankRichText } from "@avazal/schema/chat/messages/rich-text";
import type {
  ChatDraft,
  DraftKey,
  DraftsPage,
} from "@avazal/schema/chat/messages/saved";
import type { UploadedFile } from "@avazal/schema/chat/messages/uploaded-file";

export const DRAFT_SAVE_DELAY_MS = 800;

export interface DraftBody {
  readonly content: RichText;
  readonly files: readonly UploadedFile[];
}

export type DraftDecision =
  | { readonly kind: "save"; readonly body: DraftBody }
  | { readonly kind: "delete" }
  | { readonly kind: "skip" };

const SKIP: DraftDecision = { kind: "skip" };

const sameBody = (left: DraftBody, right: DraftBody) =>
  JSON.stringify(left.content) === JSON.stringify(right.content) &&
  left.files.map((file) => file.fileId).join() ===
    right.files.map((file) => file.fileId).join();

export const isBlankDraft = (body: DraftBody) =>
  isBlankRichText(body.content) && body.files.length === 0;

export const decideDraft = (
  saved: DraftBody | null,
  current: DraftBody
): DraftDecision => {
  if (isBlankDraft(current)) {
    return saved === null ? SKIP : { kind: "delete" };
  }
  if (saved !== null && sameBody(saved, current)) {
    return SKIP;
  }
  return { kind: "save", body: current };
};

export type RemoteChange =
  | { readonly kind: "keep" }
  | { readonly kind: "restore"; readonly body: DraftBody | null };

const KEEP: RemoteChange = { kind: "keep" };

export const reconcileRemote = (
  saved: DraftBody | null,
  remote: DraftBody | undefined,
  fetched: boolean
): RemoteChange => {
  if (remote === undefined) {
    return fetched && saved !== null ? { kind: "restore", body: null } : KEEP;
  }
  return saved !== null && sameBody(saved, remote)
    ? KEEP
    : { kind: "restore", body: remote };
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
