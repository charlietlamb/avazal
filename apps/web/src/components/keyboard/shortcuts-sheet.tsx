import { Kbd, KbdChord } from "@avazal/ui/components/kbd";
import { SearchField } from "@avazal/ui/components/search-field/search-field";
import { SidePanel } from "@avazal/ui/components/side-panel/side-panel";
import { useKeymap } from "@avazal/ui/hooks/keyboard/use-keymap";
import { FOCUS_RING_INSET } from "@avazal/ui/lib/keyboard/focus";
import { cn } from "@avazal/ui/lib/utils";
import { useNavigate, useRouterState } from "@tanstack/react-router";
import { useRef, useState } from "react";
import { SearchIcon } from "@/components/chat/chat-icons";
import { ShortcutsSheetGroup } from "@/components/keyboard/shortcuts-sheet-group";
import { useFirstKeysOf } from "@/keyboard/keyboard-store";
import { sectionAt, sectionsFrom } from "@/keyboard/shortcut-filter";
import {
  closeShortcutsSheet,
  useShortcutsSheetOpen,
} from "@/keyboard/shortcuts-sheet-state";

export function ShortcutsSheet() {
  const open = useShortcutsSheetOpen();
  const here = sectionAt(
    useRouterState({ select: (state) => state.location.pathname })
  );
  const [query, setQuery] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();
  const [settingsKeys] = useFirstKeysOf(["settings.open"]);
  const close = () => {
    closeShortcutsSheet();
    setQuery("");
  };
  useKeymap(
    {
      "/": () => {
        input.current?.focus();
        return true;
      },
    },
    {
      anyPane: true,
      enabled: open,
      ignore: (event) => event.target === input.current,
    }
  );
  return (
    <SidePanel initialFocus={input} onClose={close} open={open}>
      <SidePanel.Header>
        <SidePanel.Title>Keyboard shortcuts</SidePanel.Title>
        <SidePanel.Close label="Close shortcuts" />
      </SidePanel.Header>
      <SidePanel.Description>
        {here === "General"
          ? "Your keys, everywhere in Avazal"
          : `Your keys, with ${here} first because you're in ${here}`}
      </SidePanel.Description>
      <div className="px-3 pt-3 pb-1">
        <SearchField className="w-full">
          <SearchField.Icon render={<SearchIcon />} />
          <SearchField.Input
            onValue={setQuery}
            placeholder="Filter shortcuts"
            ref={input}
            value={query}
          />
          <Kbd>/</Kbd>
        </SearchField>
      </div>
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto pb-3">
        {sectionsFrom(here).map((section) => (
          <ShortcutsSheetGroup key={section} query={query} section={section} />
        ))}
      </div>
      <button
        className={cn(
          "flex h-12 shrink-0 items-center justify-between border-border border-t px-5 font-medium text-ink text-label hover:bg-alpha-4",
          FOCUS_RING_INSET
        )}
        onClick={() => {
          close();
          navigate({ to: "/settings/keyboard" }).catch(() => undefined);
        }}
        type="button"
      >
        Customize shortcuts
        {settingsKeys === undefined ? null : <KbdChord keys={settingsKeys} />}
      </button>
    </SidePanel>
  );
}
