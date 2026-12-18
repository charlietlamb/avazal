import { CommandPalette } from "@avazal/ui/components/command-palette/command-palette";
import { Kbd } from "@avazal/ui/components/kbd";
import {
  Command,
  CommandGroup,
  CommandInput,
  CommandList,
} from "@avazal/ui/components/ui/dialog/command";
import { cn } from "@avazal/ui/lib/utils";
import { RailFileIcon } from "@/components/chat/rail/rail-icons";
import { useDemoTyping } from "@/components/landing/workspace-demo/use-demo-typing";
import { COMMAND_MENU_PLACEHOLDER } from "@/components/shell/command-menu/command-menu";

const PHOTO = "/landing/shared/landscape.jpg";

export function WorkspaceDemoSearch({
  searching,
  running,
}: {
  readonly searching: boolean;
  readonly running: boolean;
}) {
  const query = useDemoTyping(searching ? "field guide" : "", running, 82);
  return (
    <div className="relative isolate flex min-h-0 flex-1 items-center justify-center overflow-hidden px-4">
      <img
        alt=""
        className="absolute inset-0 -z-10 size-full object-cover"
        height={533}
        src={PHOTO}
        width={800}
      />
      <div className="absolute inset-0 -z-10 bg-media-scrim/30" />
      <div
        className={cn(
          "relative w-full max-w-120",
          searching && "-translate-y-12"
        )}
      >
        {searching ? null : (
          <p className="mb-5 text-center font-strong text-jumbo text-media-ink text-shadow-lg tracking-heading">
            Good morning, Charlie
          </p>
        )}
        <Command
          className="h-auto overflow-visible rounded-palette bg-menu/85 p-0 shadow-palette backdrop-blur-xl"
          shouldFilter={false}
        >
          <CommandInput
            aria-label="Search commands"
            className="text-message placeholder:text-ink-muted"
            placeholder={COMMAND_MENU_PLACEHOLDER}
            trailing={<Kbd>{searching ? "esc" : "⌘K"}</Kbd>}
            value={query}
            wrapperClassName="h-12 border-0 pr-3 pl-4"
          />
          <CommandList
            className={cn(
              "absolute inset-x-0 top-full mt-1.5 rounded-palette bg-menu/95 p-1.5 shadow-palette",
              !query && "hidden"
            )}
          >
            <CommandGroup heading="Canvases">
              <CommandPalette.Row value="Field guide">
                <RailFileIcon />
                <span>Field guide</span>
              </CommandPalette.Row>
            </CommandGroup>
          </CommandList>
        </Command>
      </div>
    </div>
  );
}
