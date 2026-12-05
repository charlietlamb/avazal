import { CommandPalette } from "@avazal/ui/components/command-palette/command-palette";
import type { CommandPaletteHint } from "@avazal/ui/components/command-palette/command-palette-footer";
import { Kbd, KbdChord } from "@avazal/ui/components/kbd";
import { Command, CommandInput } from "@avazal/ui/components/ui/dialog/command";
import { useReducedMotion } from "@avazal/ui/hooks/use-reduced-motion";
import { ENTER_MOTION } from "@avazal/ui/lib/motion";
import { cn } from "@avazal/ui/lib/utils";
import {
  type ReactNode,
  type RefObject,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
} from "react";
import { useInlineCommandMenu } from "@/command-menu/command-menu-state";
import type { CommandMenuApp } from "@/command-menu/command-menu-types";
import { useCommandMenuContents } from "@/command-menu/sources/command-sources";
import { COMMAND_MENU_PLACEHOLDER } from "@/components/shell/command-menu/command-menu";
import { CommandMenuResults } from "@/components/shell/command-menu/command-menu-results";
import { CommandMenuTabs } from "@/components/shell/command-menu/command-menu-tabs";
import { useCommandMenu } from "@/components/shell/command-menu/use-command-menu";
import { useFirstKeysOf } from "@/keyboard/keyboard-store";

const HINTS: readonly CommandPaletteHint[] = [
  { keys: "up down", label: "Move" },
  { keys: "tab", label: "Switch app" },
  { keys: "enter", label: "Open" },
  { keys: "mod+enter", label: "New tab" },
];

export function NewTabSearch({
  children,
  input,
}: {
  readonly children?: ReactNode;
  readonly input: RefObject<HTMLInputElement | null>;
}) {
  const root = useRef<HTMLDivElement>(null);
  const still = useReducedMotion();
  const [open, setOpen] = useState(false);
  const [shown, setShown] = useState(false);
  const [query, setQuery] = useState("");
  const [app, setApp] = useState<CommandMenuApp>("all");
  const [menuKeys] = useFirstKeysOf(["menu.toggle"]);
  const show = () => {
    setOpen(true);
    setShown(true);
  };
  const settle = () => {
    setShown(false);
    setQuery("");
    setApp("all");
  };
  const close = () => {
    setOpen(false);
    if (still) {
      settle();
    }
  };
  useInlineCommandMenu({
    open,
    toggle: () => {
      if (open) {
        close();
        return;
      }
      input.current?.focus();
      show();
    },
  });
  const menu = useCommandMenu({
    app,
    contents: useCommandMenuContents(),
    onAppChange: setApp,
    onClose: close,
    onQueryChange: (value) => {
      setQuery(value);
      show();
    },
    query,
  });
  const closeFromOutside = useEffectEvent(close);
  useEffect(() => {
    if (!open) {
      return;
    }
    const outside = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) {
        closeFromOutside();
      }
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [open]);
  useEffect(() => {
    const page = root.current?.closest("section");
    const keepFocus = (event: MouseEvent) => {
      if (event.target === page) {
        event.preventDefault();
      }
    };
    page?.addEventListener("mousedown", keepFocus);
    return () => page?.removeEventListener("mousedown", keepFocus);
  }, []);
  return (
    <Command
      className={cn(
        "group/new-tab-search relative h-auto overflow-visible rounded-none bg-transparent p-0 transition-[translate] duration-sheet ease-sheet motion-reduce:transition-none",
        open && "-translate-y-[min(13.5rem,25vh)]"
      )}
      data-design="new-tab-search"
      data-open={open || undefined}
      loop
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.preventDefault();
          close();
          return;
        }
        if (!open && event.key === "ArrowDown") {
          show();
          return;
        }
        menu.onKeyDown(event);
      }}
      onTransitionEnd={(event) => {
        if (event.target === event.currentTarget && !open) {
          settle();
        }
      }}
      onValueChange={menu.setSelected}
      ref={root}
      shouldFilter={false}
      value={menu.selected}
    >
      {children}
      <CommandInput
        aria-expanded={open}
        aria-label="Search commands"
        autoFocus
        className="text-message placeholder:text-ink-muted"
        icon={
          <CommandPalette.SearchIcon className="size-4 shrink-0 text-ink-muted" />
        }
        onPointerDown={show}
        onValueChange={menu.changeQuery}
        placeholder={COMMAND_MENU_PLACEHOLDER}
        ref={input}
        trailing={
          open ? <Kbd>esc</Kbd> : menuKeys && <KbdChord keys={menuKeys} />
        }
        value={query}
        wrapperClassName="h-12 rounded-palette border-0 bg-menu/85 pr-3 pl-4 shadow-palette dark:shadow-[inset_0_1px_0_rgb(255_255_255/14%),inset_0_0_0_1px_rgb(255_255_255/10%),0_16px_48px_rgb(0_0_0/35%)] backdrop-blur-xl backdrop-saturate-160 transition-[background-color] focus-within:bg-menu dark:bg-menu/45 dark:focus-within:bg-menu/60"
      />
      {shown ? (
        <div
          className={cn(
            "absolute inset-x-0 top-full z-20 mt-1.5 flex origin-top starting:scale-98 flex-col overflow-clip rounded-palette bg-menu/95 shadow-palette backdrop-blur-xl backdrop-saturate-160 dark:bg-menu/85",
            ENTER_MOTION,
            !open && "pointer-events-none scale-98 opacity-0 duration-exit"
          )}
          data-design="new-tab-search-results"
          inert={!open}
        >
          <CommandMenuTabs app={app} onAppChange={menu.switchApp} />
          <CommandMenuResults {...menu.results} className="max-h-90" />
          <CommandPalette.Footer
            action={<span className="pr-2">esc to close</span>}
            hints={HINTS}
          />
        </div>
      ) : null}
    </Command>
  );
}
