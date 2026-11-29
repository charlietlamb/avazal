import { TerminalWindowIcon } from "@phosphor-icons/react";

export function OtherAgentMark() {
  return (
    <span
      aria-hidden="true"
      className="flex size-5 shrink-0 items-center justify-center rounded-sm bg-alpha-4 text-icon ring-1 ring-border-subtle"
    >
      <TerminalWindowIcon className="size-3.5" />
    </span>
  );
}
