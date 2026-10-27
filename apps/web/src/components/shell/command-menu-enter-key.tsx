import { Kbd } from "@avazal/ui/components/kbd";
import { CommandShortcut } from "@avazal/ui/components/ui/command";
import { cn } from "@avazal/ui/lib/utils";

export function CommandMenuEnterKey({
  always = false,
}: {
  readonly always?: boolean;
}) {
  return (
    <CommandShortcut
      className={cn(
        "ml-0 flex",
        !always && "hidden group-data-[selected=true]/command-item:flex"
      )}
    >
      <Kbd>↵</Kbd>
    </CommandShortcut>
  );
}
