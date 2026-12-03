import type { Conversation } from "@avazal/schema/chat/chat";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { MENU_NOTE } from "@avazal/ui/lib/popup";
import { HashIcon } from "@/components/chat/chat-icons";
import { RemovablePill } from "@/components/triggers/pills/removable-pill";

const ICON = "size-2.5 shrink-0 text-icon";

export function ReadsField({
  channels,
  onChange,
  reads,
}: {
  readonly channels: readonly Conversation[];
  readonly onChange: (reads: readonly Conversation["id"][]) => void;
  readonly reads: readonly Conversation["id"][];
}) {
  const selected = new Set<string>(reads);
  const names = new Map<string, string | null>();
  const unpicked: Conversation[] = [];
  for (const channel of channels) {
    if (selected.has(channel.id)) {
      names.set(channel.id, channel.name);
    } else {
      unpicked.push(channel);
    }
  }
  return (
    <span className="flex min-w-0 flex-wrap items-center gap-1.5">
      {reads.map((id) => {
        const name = names.get(id) ?? "Direct message";
        return (
          <RemovablePill
            key={id}
            label={`#${name}`}
            lead={<HashIcon className={ICON} />}
            onRemove={() => onChange(reads.filter((read) => read !== id))}
          >
            {name}
          </RemovablePill>
        );
      })}
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger className="ml-0.5 text-ink-muted text-label leading-4.5 outline-none hover:text-ink focus-visible:text-ink">
          + channel
        </DropdownMenuTrigger>
        <DropdownMenuContent className="max-h-80 w-52 overflow-y-auto">
          {unpicked.length === 0 ? (
            <p className={MENU_NOTE}>No more channels to read.</p>
          ) : (
            unpicked.map((channel) => (
              <DropdownMenuItem
                key={channel.id}
                onClick={() => onChange([...reads, channel.id])}
              >
                <HashIcon className={ICON} />
                {channel.name ?? "channel"}
              </DropdownMenuItem>
            ))
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    </span>
  );
}
