import { Avatar } from "@avazal/ui/components/avatar/avatar";
import { EmptyState } from "@avazal/ui/components/feedback/empty-state";
import { List } from "@avazal/ui/components/list/list";
import type { AvatarTone } from "@avazal/ui/lib/styles/avatar-styles";

const SAMPLES: readonly {
  readonly letter: string;
  readonly tone: AvatarTone;
}[] = [
  { letter: "C", tone: "cobalt" },
  { letter: "G", tone: "leaf" },
  { letter: "R", tone: "rose" },
];

export function IdentityEmpty() {
  return (
    <List.Empty
      className="items-center gap-1 pt-7 pb-8 text-center"
      variant="inline"
    >
      <div aria-hidden="true" className="flex pb-2">
        {SAMPLES.map(({ letter, tone }) => (
          <Avatar
            className="not-first:-ml-1 rounded-tile ring-2 ring-panel"
            key={letter}
            size={24}
          >
            <Avatar.Fallback tone={tone}>{letter}</Avatar.Fallback>
          </Avatar>
        ))}
      </div>
      <EmptyState.Title className="font-medium text-ink">
        No identities yet
      </EmptyState.Title>
      <EmptyState.Description className="text-ink-muted text-label">
        Give Claude Code, a Grok bot or your own scripts a name to post as.
      </EmptyState.Description>
    </List.Empty>
  );
}
