import { Kbd, KbdChord } from "@avazal/ui/components/kbd";
import { SearchField } from "@avazal/ui/components/search-field/search-field";
import { SidePanel } from "@avazal/ui/components/side-panel/side-panel";
import { useKeymap } from "@avazal/ui/hooks/keyboard/use-keymap";
import { useMetaKeyLabel } from "@avazal/ui/hooks/keyboard/use-meta-key-label";
import { FOCUS_RING_INSET } from "@avazal/ui/lib/keyboard/focus";
import { cn } from "@avazal/ui/lib/utils";
import { useNavigate, useRouterState } from "@tanstack/react-router";
import { useRef, useState } from "react";
import { SearchIcon } from "@/components/chat/chat-icons";
import { ShortcutsSheetGroup } from "@/components/keyboard/shortcuts-sheet-group";
import {
  onDesktop,
  useFirstKeysOf,
  useKeyboardSettings,
} from "@/keyboard/keyboard-store";
import { sheetSections } from "@/keyboard/sheet-sections";
import { sectionAt } from "@/keyboard/shortcut-filter";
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
  const needle = query.trim().toLowerCase();
  const sections = sheetSections(here, {
    mod: useMetaKeyLabel(),
    needle,
    onDesktop,
    settings: useKeyboardSettings(),
  });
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
        Your keys, with {here} first
      </SidePanel.Description>
      <div className="px-3 py-3">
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
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
        {sections.map(({ rows, section }) => (
          <ShortcutsSheetGroup
            key={section}
            needle={needle}
            rows={rows}
            section={section}
          />
        ))}
        {sections.length === 0 ? (
          <p className="px-5 pt-3 text-ink-faint text-xs leading-4">
            No shortcuts match.
          </p>
        ) : null}
      </div>
      <button
        className={cn(
          "flex h-11 shrink-0 items-center justify-between border-border border-t px-5 text-ink-muted text-label hover:bg-alpha-4 hover:text-ink",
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
