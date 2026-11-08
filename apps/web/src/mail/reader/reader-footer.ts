import type { ThreadDetail, Waiting } from "@avazal/schema/mail/ai";

export type ReaderFooter =
  | { readonly kind: "none" }
  | { readonly kind: "noReply" }
  | { readonly kind: "skipped" }
  | { readonly kind: "waiting"; readonly waiting: Waiting };

export const readerFooter = ({
  thread,
  sender,
}: ThreadDetail): ReaderFooter => {
  if (sender.override?._tag === "SkipInbox") {
    return { kind: "skipped" };
  }
  if (thread.tab === "waiting") {
    return thread.waiting
      ? { kind: "waiting", waiting: thread.waiting }
      : { kind: "none" };
  }
  return thread.tab === "needs_reply" ? { kind: "none" } : { kind: "noReply" };
};
