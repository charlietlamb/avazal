import { CommandPalette } from "@avazal/ui/components/command-palette/command-palette";
import type { CommandPaletteHint } from "@avazal/ui/components/command-palette/command-palette-footer";
import {
  Command,
  CommandGroup,
  CommandList,
} from "@avazal/ui/components/ui/dialog/command";
import { PALETTE_GROUP } from "@avazal/ui/lib/popup";
import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { LOG_PATH } from "@/ledger/components/shell/dashboard-pages";
import { DashboardCommandRow } from "@/ledger/features/command-menu/dashboard-command-row";
import { DashboardSearchRow } from "@/ledger/features/command-menu/dashboard-search-row";
import {
  type DashboardCommand,
  useDashboardCommands,
} from "@/ledger/features/command-menu/use-dashboard-commands";

const HINTS: readonly CommandPaletteHint[] = [
  { keys: "up down", label: "Move" },
  { keys: "enter", label: "Open" },
];

export function DashboardCommandList({
  onClose,
}: {
  readonly onClose: () => void;
}) {
  const navigate = useNavigate();
  const [query, setQuery] = useState("");
  const text = query.trim();
  const groups = useDashboardCommands(text !== "");
  const run = (command: DashboardCommand) => {
    onClose();
    command.run();
  };
  return (
    <Command className="rounded-none bg-transparent p-0" loop>
      <CommandPalette.Input
        label="Search commands"
        onValueChange={setQuery}
        placeholder="Jump to a page or chain"
        value={query}
      />
      <CommandList className="max-h-97 scroll-py-1.5 p-1.5">
        {groups.map((group) => (
          <CommandGroup
            className={PALETTE_GROUP}
            heading={group.heading}
            key={group.heading}
          >
            {group.items.map((command) => (
              <DashboardCommandRow
                command={command}
                key={command.key}
                onSelect={() => run(command)}
              />
            ))}
          </CommandGroup>
        ))}
        {text === "" ? null : (
          <DashboardSearchRow
            onSelect={() => {
              onClose();
              navigate({ to: LOG_PATH, search: { q: text } });
            }}
            text={text}
          />
        )}
      </CommandList>
      {text === "" ? <CommandPalette.Footer hints={HINTS} /> : null}
    </Command>
  );
}
