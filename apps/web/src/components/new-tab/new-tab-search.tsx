import { Kbd, KbdChord } from "@avazal/ui/components/kbd";
import { Command, CommandInput } from "@avazal/ui/components/ui/dialog/command";
import { cn } from "@avazal/ui/lib/utils";
import { useEffect, useRef, useState } from "react";
import { useInlineCommandMenu } from "@/command-menu/command-menu-state";
import type { CommandMenuApp } from "@/command-menu/command-menu-types";
import { useCommandMenuContents } from "@/command-menu/sources/command-sources";
import { COMMAND_MENU_PLACEHOLDER } from "@/components/shell/command-menu/command-menu";
import {
  CommandMenuFooter,
  type CommandMenuHint,
} from "@/components/shell/command-menu/command-menu-footer";
import { MenuSearchGlyph } from "@/components/shell/command-menu/command-menu-glyphs";
import { CommandMenuResults } from "@/components/shell/command-menu/command-menu-results";
import { CommandMenuTabs } from "@/components/shell/command-menu/command-menu-tabs";
import { useCommandMenu } from "@/components/shell/command-menu/use-command-menu";
import { useFirstKeysOf } from "@/keyboard/keyboard-store";

const HINTS: readonly CommandMenuHint[] = [
  { keys: "↑↓", label: "Move" },
  { keys: "⇥", label: "Switch app" },
  { keys: "↵", label: "Open" },
  { keys: "⌘↵", label: "New tab" },
];

export function NewTabSearch() {
  const input = useRef<HTMLInputElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [app, setApp] = useState<CommandMenuApp>("all");
  const [menuKeys] = useFirstKeysOf(["menu.toggle"]);
  const close = () => {
    setOpen(false);
    setQuery("");
    setApp("all");
  };
  useInlineCommandMenu({
    open,
    toggle: () => {
      if (open) {
        close();
        input.current?.blur();
        return;
      }
      input.current?.focus();
      setOpen(true);
    },
  });
  const menu = useCommandMenu({
    app,
    contents: useCommandMenuContents(),
    onAppChange: setApp,
    onClose: close,
    onQueryChange: (value) => {
      setQuery(value);
      setOpen(true);
    },
    query,
  });
  useEffect(() => {
    if (!open) {
      return;
    }
    const outside = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) {
        close();
      }
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [open]);
  return (
    <Command
      className={cn(
        "relative h-auto overflow-visible rounded-none bg-transparent p-0 transition-[translate] duration-250 ease-out motion-reduce:transition-none",
        open && "-translate-y-[min(13.5rem,25vh)]"
      )}
      data-design="new-tab-search"
      loop
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.preventDefault();
          close();
          input.current?.blur();
          return;
        }
        if (!open && event.key === "ArrowDown") {
          setOpen(true);
          return;
        }
        menu.onKeyDown(event);
      }}
      onValueChange={menu.setSelected}
      ref={root}
      shouldFilter={false}
      value={menu.selected}
    >
      <CommandInput
        aria-expanded={open}
        aria-label="Search commands"
        autoFocus
        className="text-message"
        icon={<MenuSearchGlyph className="size-4 shrink-0 text-ink-faint" />}
        onPointerDown={() => setOpen(true)}
        onValueChange={menu.changeQuery}
        placeholder={COMMAND_MENU_PLACEHOLDER}
        ref={input}
        trailing={
          open ? <Kbd>esc</Kbd> : menuKeys && <KbdChord keys={menuKeys} />
        }
        value={query}
        wrapperClassName="h-12 rounded-xl border-0 bg-menu pr-3 pl-4 shadow-(--shadow-control) focus-within:shadow-[inset_0_0_0_1px_var(--color-ring-line)]"
      />
      {open ? (
        <div
          className="absolute inset-x-0 top-full z-20 mt-1.5 flex origin-top starting:scale-98 flex-col overflow-clip rounded-xl bg-menu starting:opacity-0 shadow-palette transition-[scale,opacity] duration-200 ease-out motion-reduce:starting:scale-100"
          data-design="new-tab-search-results"
        >
          <CommandMenuTabs app={app} onAppChange={menu.switchApp} />
          <CommandMenuResults {...menu.results} className="max-h-90" />
          <CommandMenuFooter
            action={<span className="pr-2">esc to close</span>}
            hints={HINTS}
          />
        </div>
      ) : null}
    </Command>
  );
}
