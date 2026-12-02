import { cn } from "@avazal/ui/lib/utils";
import { type KeyboardEvent, useRef } from "react";

export type CellExit = "save" | "blur" | "cancel" | "next" | "previous";

const TEXT =
  "field-sizing-content w-full min-w-0 resize-none bg-transparent text-ink text-label leading-4.5 outline-none placeholder:text-ink-faint [overflow-wrap:anywhere]";

const exitOf = (event: KeyboardEvent): CellExit | null => {
  if (event.key === "Escape") {
    return "cancel";
  }
  if (event.key === "Tab") {
    return event.shiftKey ? "previous" : "next";
  }
  return event.key === "Enter" && !event.shiftKey ? "save" : null;
};

export function CellInput({
  className,
  initial,
  invalid = false,
  label,
  onExit,
  placeholder,
  wrap = false,
}: {
  readonly className?: string;
  readonly initial: string;
  readonly invalid?: boolean;
  readonly label: string;
  readonly onExit: (exit: CellExit, raw: string) => boolean;
  readonly placeholder?: string;
  readonly wrap?: boolean;
}) {
  const settled = useRef(false);
  const leave = (exit: CellExit, raw: string) => {
    if (settled.current) {
      return;
    }
    settled.current = true;
    settled.current = onExit(exit, raw);
  };
  return (
    <textarea
      aria-invalid={invalid}
      aria-label={label}
      autoFocus
      className={cn(TEXT, !wrap && "overflow-hidden whitespace-pre", className)}
      defaultValue={initial}
      onBlur={(event) => leave("blur", event.currentTarget.value)}
      onChange={() => {
        settled.current = false;
      }}
      onFocus={(event) => {
        const end = event.currentTarget.value.length;
        event.currentTarget.setSelectionRange(end, end);
      }}
      onKeyDown={(event) => {
        const exit = exitOf(event);
        if (exit !== null) {
          event.preventDefault();
          event.stopPropagation();
          leave(exit, event.currentTarget.value);
        }
      }}
      placeholder={placeholder}
      rows={1}
    />
  );
}
