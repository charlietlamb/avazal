import { Button } from "@avazal/ui/components/button";
import { XIcon } from "@phosphor-icons/react";
import type { ReactNode } from "react";
import { useMailUiDispatch } from "@/mail/use-mail-ui";

export function ReaderSidePane({
  children,
  label,
}: {
  readonly children: ReactNode;
  readonly label: string;
}) {
  const dispatch = useMailUiDispatch();
  return (
    <aside
      aria-label={label}
      className="hidden w-[360px] shrink-0 flex-col border-border border-l xl:flex 2xl:w-[400px]"
      data-side-pane
    >
      <div className="flex h-10 shrink-0 items-center gap-0.5 border-border border-b pr-2 pl-3">
        <h2 className="flex h-6 items-center rounded-[5px] bg-selected px-2 font-medium text-ink text-xs leading-4">
          {label}
        </h2>
        <Button
          aria-label="Close side pane"
          className="ml-auto size-6 text-icon"
          onClick={() => dispatch({ type: "togglePane" })}
          size="mail-icon"
          variant="ghost"
        >
          <XIcon />
        </Button>
      </div>
      {children}
    </aside>
  );
}
