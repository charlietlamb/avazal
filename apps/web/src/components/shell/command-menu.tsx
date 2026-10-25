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
import type {
  CommandMenuGroup,
  CommandMenuItem,
} from "@/command-menu/command-menu-types";
import { menuScore } from "@/command-menu/menu-score";
import { CommandMenuRow } from "@/components/shell/command-menu-row";
import { SCRIM_BACKDROP } from "@/components/shell/scrim-backdrop";

const GROUP =
  "p-0 **:[[cmdk-group-heading]]:h-auto **:[[cmdk-group-heading]]:px-2.5 **:[[cmdk-group-heading]]:pb-1.5 **:[[cmdk-group-heading]]:text-ink-faint **:[[cmdk-group-heading]]:text-xs **:[[cmdk-group-heading]]:leading-4";

const INPUT_ROW =
  "[&_[data-slot=command-input-wrapper]]:m-0 [&_[data-slot=command-input-wrapper]>div]:h-13 [&_[data-slot=command-input-wrapper]>div]:gap-2.5 [&_[data-slot=command-input-wrapper]>div]:px-4 [&_[data-slot=command-input-wrapper]_svg]:size-3.75 [&_[data-slot=command-input-wrapper]_svg]:text-ink-faint";

const filter = (_value: string, search: string, keywords?: string[]) =>
  menuScore(keywords?.join(" ") ?? "", search);

export function CommandMenu({
  groups,
  onClose,
  onQueryChange,
  open,
  placeholder,
}: {
  readonly groups: readonly CommandMenuGroup[];
  readonly onClose: () => void;
  readonly onQueryChange: (query: string) => void;
  readonly open: boolean;
  readonly placeholder: string;
}) {
  const run = (item: CommandMenuItem) => {
    onClose();
    item.onSelect();
  };
  return (
    <CommandDialog
      className={cn(
        "top-35 w-150 animate-none! gap-0 rounded-panel border-0 bg-raised shadow-menu sm:max-w-150 [[data-slot=dialog-overlay]:has(~&)]:animate-none!",
        SCRIM_BACKDROP
      )}
      description="Run a command or jump to a place"
      onOpenChange={(next) => {
        if (!next) {
          onClose();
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
            aria-label="Search commands"
            className="pr-10 text-ink text-title leading-5 placeholder:text-ink-faint"
            onValueChange={onQueryChange}
            placeholder={placeholder}
          />
          <Kbd className="absolute top-4.25 right-4" variant="muted">
            esc
          </Kbd>
        </div>
        <CommandList className="max-h-105 scroll-py-1.5 p-1.5">
          <CommandEmpty className="px-2.5 py-6 text-ink-faint text-label">
            Nothing matches
          </CommandEmpty>
          {groups.map((group, index) => (
            <CommandGroup
              className={cn(
                GROUP,
                index === 0
                  ? "**:[[cmdk-group-heading]]:pt-2"
                  : "**:[[cmdk-group-heading]]:pt-3"
              )}
              forceMount={group.items.some((item) => item.alwaysShown)}
              heading={group.heading}
              key={group.heading}
            >
              {group.items.map((item) => (
                <CommandMenuRow
                  item={item}
                  key={item.key}
                  onSelect={() => run(item)}
                />
              ))}
            </CommandGroup>
          ))}
        </CommandList>
        <footer className="flex h-9 shrink-0 items-center gap-4 border-border border-t px-4 text-ink-faint text-xs leading-4">
          <span>↑↓ to move</span>
          <span>↵ to run</span>
        </footer>
      </Command>
    </CommandDialog>
  );
}
