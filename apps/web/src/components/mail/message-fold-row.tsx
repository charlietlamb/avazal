import type { Message } from "@avazal/schema/mail";
import { CaretUpDownIcon } from "@phosphor-icons/react";
import { keyGlyphs, keysFor } from "@/mail/keymap";
import { mailClient } from "@/mail/mail-queries";
import { foldSummary } from "@/mail/message-people";
import { useRunCommand } from "@/mail/use-run-command";

export function MessageFoldRow({
  messages,
}: {
  readonly messages: readonly Message[];
}) {
  const run = useRunCommand();
  const { count, detail } = foldSummary(messages, mailClient.self);
  return (
    <button
      className="flex h-9 shrink-0 cursor-pointer items-center gap-3 border-border border-b text-left hover:bg-selected"
      onClick={() => run("thread.expand")}
      type="button"
    >
      <span className="flex size-5 shrink-0 items-center justify-center">
        <CaretUpDownIcon className="size-3 text-icon" />
      </span>
      <span className="text-[13px] text-ink-secondary leading-4">{count}</span>
      <span className="min-w-0 flex-1 truncate text-ink-faint text-xs leading-4">
        {detail}
      </span>
      <kbd className="font-sans text-ink-faint text-xs leading-4">
        {keyGlyphs(keysFor("thread.expand")).join(" ")}
      </kbd>
    </button>
  );
}
