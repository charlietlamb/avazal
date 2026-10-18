import type { Message } from "@avazal/schema/mail";
import { cn } from "@avazal/ui/lib/utils";
import { CaretRightIcon } from "@phosphor-icons/react";
import { useState } from "react";

export function UpdateOriginalEmail({
  message,
}: {
  readonly message: Message;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className="flex flex-col gap-3">
      <button
        aria-expanded={open}
        className="flex h-7 shrink-0 cursor-pointer items-center gap-2 self-start text-[13px] text-ink-muted leading-4"
        onClick={() => setOpen((value) => !value)}
        type="button"
      >
        <CaretRightIcon
          className={cn("size-3 shrink-0", open && "rotate-90")}
          weight="bold"
        />
        Show original email
      </button>
      {open ? (
        <div className="flex flex-col gap-3 text-[14px] text-ink-body leading-[22px]">
          {message.body.map((paragraph) => (
            <p key={paragraph}>{paragraph}</p>
          ))}
        </div>
      ) : null}
    </div>
  );
}
