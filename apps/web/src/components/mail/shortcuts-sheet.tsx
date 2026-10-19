import { Kbd } from "@avazal/ui/components/ui/kbd";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from "@avazal/ui/components/ui/sheet";
import { cn } from "@avazal/ui/lib/utils";
import { useRef } from "react";
import { ShortcutsGroup } from "@/components/mail/shortcuts-group";
import { SCRIM_BACKDROP } from "@/mail/command-menu-styles";
import { useMailUiDispatch, useMailUiSelect } from "@/mail/use-mail-ui";

const GROUPS = ["Navigate", "Thread", "Compose", "App"] as const;

export function ShortcutsSheet() {
  const open = useMailUiSelect((state) => state.overlay === "help");
  const dispatch = useMailUiDispatch();
  const list = useRef<HTMLDivElement>(null);
  const close = () => dispatch({ type: "overlay", overlay: "none" });
  return (
    <Sheet
      onOpenChange={(next) => {
        if (!next) {
          close();
        }
      }}
      open={open}
    >
      <SheetContent
        className={cn(
          "gap-0 border-0 bg-raised shadow-menu motion-reduce:transition-opacity sm:data-[side=right]:w-[360px] sm:data-[side=right]:rounded-[12px] sm:data-[side=right]:border-0",
          SCRIM_BACKDROP
        )}
        initialFocus={list}
        showCloseButton={false}
        side="right"
      >
        <header className="flex h-12 shrink-0 items-center justify-between border-border border-b pr-3 pl-5">
          <SheetTitle className="font-medium text-[13px] text-ink leading-4">
            Keyboard shortcuts
          </SheetTitle>
          <button
            aria-label="Close shortcuts"
            className="rounded outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
            onClick={close}
            type="button"
          >
            <Kbd variant="muted">esc</Kbd>
          </button>
        </header>
        <SheetDescription className="sr-only">
          Every keyboard shortcut in mail, grouped by where it works
        </SheetDescription>
        <div
          className="flex min-h-0 flex-1 flex-col overflow-y-auto pb-3 outline-none"
          ref={list}
          tabIndex={-1}
        >
          {GROUPS.map((group) => (
            <ShortcutsGroup group={group} key={group} />
          ))}
        </div>
      </SheetContent>
    </Sheet>
  );
}
