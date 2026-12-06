import { MessageText } from "@/ledger/features/timeline/message-text";

export function TimelineMessage({ text }: { readonly text: string }) {
  return (
    <p className="mt-2 line-clamp-3 max-w-140 whitespace-pre-line py-0.5 pl-3 text-ink-body text-sm/5.25 shadow-[inset_2px_0_0_var(--color-line-strong)]">
      <MessageText text={text} />
    </p>
  );
}
