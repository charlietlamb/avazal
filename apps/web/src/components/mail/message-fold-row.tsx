import type { ThreadMessage } from "@avazal/schema/mail-ai";
import { CaretUpDownIcon } from "@phosphor-icons/react";
import { foldSummary } from "@/mail/people";

export function MessageFoldRow({
  messages,
  onUnfold,
}: {
  readonly messages: readonly ThreadMessage[];
  readonly onUnfold: () => void;
}) {
  const { count, detail } = foldSummary(messages);
  return (
    <button
      className="flex h-9 shrink-0 cursor-pointer items-center gap-3 border-border border-b text-left hover:bg-selected/60"
      data-message="fold"
      onClick={onUnfold}
      type="button"
    >
      <span className="flex size-5 shrink-0 items-center justify-center">
        <CaretUpDownIcon className="size-3 text-icon" />
      </span>
      <span className="text-[13px] text-ink-secondary leading-4">{count}</span>
      <span className="min-w-0 flex-1 truncate text-ink-faint text-xs leading-4">
        {detail}
      </span>
    </button>
  );
}
