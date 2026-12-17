import { CommandPalette } from "@avazal/ui/components/command-palette/command-palette";
import { KbdChord } from "@avazal/ui/components/kbd";
import {
  Command,
  CommandGroup,
  CommandList,
} from "@avazal/ui/components/ui/dialog/command";
import { PALETTE_NAME, PALETTE_PANEL } from "@avazal/ui/lib/popup";
import { cn } from "@avazal/ui/lib/utils";
import { motion } from "motion/react";
import { HashIcon } from "@/components/chat/chat-icons";
import { demoMotion } from "@/components/landing/demo/demo-motion";
import { CommandMenuSearchRow } from "@/components/shell/command-menu/command-menu-search-row";
import { shortcutOf } from "@/keyboard/shortcuts";

export function WorkspaceDemoCommand() {
  return (
    <motion.div
      animate={{ opacity: 1 }}
      className={cn(
        PALETTE_PANEL,
        "absolute inset-x-2 top-16 z-20 mx-auto max-w-130"
      )}
      exit={{ opacity: 0, transition: demoMotion()?.exit }}
      initial={{ opacity: 0 }}
      transition={demoMotion()?.enter}
    >
      <Command
        className="rounded-none bg-transparent p-0"
        shouldFilter={false}
        value="launch"
      >
        <CommandPalette.Input
          label="Search commands"
          onValueChange={() => undefined}
          placeholder="Jump to a conversation or run a command"
          value="launch"
        />
        <CommandList className="p-1">
          <CommandGroup heading="Channels">
            <CommandPalette.Row value="launch">
              <HashIcon className="size-4 text-icon" />
              <span className={PALETTE_NAME}>launch</span>
            </CommandPalette.Row>
          </CommandGroup>
          <CommandMenuSearchRow onSelect={() => undefined} text="launch" />
        </CommandList>
        <CommandPalette.Footer
          hints={[
            { keys: "enter", label: "Open" },
            { keys: "mod+enter", label: "New tab" },
          ]}
        />
      </Command>
      <div className="absolute top-2.5 right-12">
        <KbdChord keys={shortcutOf("menu.toggle").keys.join(" ")} />
      </div>
    </motion.div>
  );
}
