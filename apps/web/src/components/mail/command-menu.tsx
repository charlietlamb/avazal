import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandList,
} from "@avazal/ui/components/ui/command";
import { CommandDialog } from "@avazal/ui/components/ui/command-dialog";
import { Kbd } from "@avazal/ui/components/ui/kbd";
import { cn } from "@avazal/ui/lib/utils";
import { EnvelopeSimpleIcon } from "@phosphor-icons/react";
import { ACTION_ICONS } from "@/components/mail/command-menu-icons";
import { CommandMenuRow } from "@/components/mail/command-menu-row";
import { menuScore } from "@/mail/command-menu-items";
import { SCRIM_BACKDROP } from "@/mail/command-menu-styles";
import { useCommandMenu } from "@/mail/use-command-menu";

const GROUP =
  "p-0 **:[[cmdk-group-heading]]:h-auto **:[[cmdk-group-heading]]:px-2.5 **:[[cmdk-group-heading]]:pb-1.5 **:[[cmdk-group-heading]]:text-ink-faint **:[[cmdk-group-heading]]:text-xs **:[[cmdk-group-heading]]:leading-4";

const INPUT_ROW =
  "[&_[data-slot=command-input-wrapper]]:m-0 [&_[data-slot=command-input-wrapper]>div]:h-[52px] [&_[data-slot=command-input-wrapper]>div]:gap-2.5 [&_[data-slot=command-input-wrapper]>div]:px-4 [&_[data-slot=command-input-wrapper]_svg]:size-[15px] [&_[data-slot=command-input-wrapper]_svg]:text-ink-faint";

const filter = (_value: string, search: string, keywords?: string[]) =>
  menuScore(keywords?.join(" ") ?? "", search);

export function CommandMenu(props: Parameters<typeof useCommandMenu>[0]) {
  const { open, close, actions, threads, runAction, openThread } =
    useCommandMenu(props);
  return (
    <CommandDialog
      className={cn(
        "top-[140px] w-[600px] animate-none! gap-0 rounded-[12px] border-0 bg-raised shadow-menu sm:max-w-[600px] [[data-slot=dialog-overlay]:has(~&)]:animate-none!",
        SCRIM_BACKDROP
      )}
      description="Run an action or jump to a thread"
      onOpenChange={(next) => {
        if (!next) {
          close();
        }
      }}
      open={open}
      title="Command menu"
    >
      <Command
        className={cn("rounded-none bg-transparent p-0", INPUT_ROW)}
        filter={filter}
        loop
      >
        <div className="relative">
          <CommandInput
            aria-label="Search commands and threads"
            className="pr-10 text-[15px] text-ink leading-5 placeholder:text-ink-faint"
            placeholder="Type a command or search threads"
          />
          <Kbd className="absolute top-[17px] right-4" variant="muted">
            esc
          </Kbd>
        </div>
        <CommandList className="max-h-[420px] scroll-py-1.5 p-1.5">
          <CommandEmpty className="px-2.5 py-6 text-[13px] text-ink-faint">
            Nothing matches
          </CommandEmpty>
          <CommandGroup
            className={cn(GROUP, "**:[[cmdk-group-heading]]:pt-2")}
            heading="Actions"
          >
            {actions.map((item) => (
              <CommandMenuRow
                icon={ACTION_ICONS[item.icon]}
                key={item.key}
                label={item.label}
                onSelect={() => runAction(item)}
                trailing={item.hint}
                value={`action:${item.key}`}
              />
            ))}
          </CommandGroup>
          <CommandGroup
            className={cn(GROUP, "**:[[cmdk-group-heading]]:pt-3")}
            heading="Threads"
          >
            {threads.map((item) => (
              <CommandMenuRow
                icon={EnvelopeSimpleIcon}
                key={item.key}
                label={item.subject}
                onSelect={() => openThread(item)}
                trailing={item.meta}
                value={`thread:${item.key}`}
              />
            ))}
          </CommandGroup>
        </CommandList>
        <footer className="flex h-9 shrink-0 items-center gap-4 border-border border-t px-4 text-ink-faint text-xs leading-4">
          <span>↑↓ to move</span>
          <span>↵ to run</span>
        </footer>
      </Command>
    </CommandDialog>
  );
}
