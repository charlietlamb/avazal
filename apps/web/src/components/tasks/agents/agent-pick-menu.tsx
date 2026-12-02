import type { AgentChoice } from "@avazal/schema/tasks/agent-claim";
import {
  DropdownMenu,
  type DropdownMenuActions,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { PickerSearch } from "@avazal/ui/components/table-toolbar/picker-search";
import { DateTime } from "effect";
import { type ReactNode, useRef, useState } from "react";
import { AgentPickGroup } from "@/components/tasks/agents/agent-pick-group";
import { AgentPickItem } from "@/components/tasks/agents/agent-pick-item";
import type { EditorProps } from "@/components/tasks/cells/editors/editor-props";
import { choiceId, claimOf, pickValue } from "@/tasks/agents/agent-claim";
import { pickGroups, pickMatches } from "@/tasks/agents/agent-pick";
import { useAgentDirectory } from "@/tasks/agents/use-agent-directory";
import { useViewer } from "@/tasks/agents/use-viewer";

export function AgentPickMenu({
  cell,
  children,
  design,
  lane,
  opened,
  save,
  value,
}: Pick<
  EditorProps,
  "cell" | "design" | "lane" | "opened" | "save" | "value"
> & { readonly children: ReactNode }) {
  const directory = useAgentDirectory();
  const choices = directory.data ?? [];
  const viewer = useViewer();
  const [query, setQuery] = useState("");
  const actions = useRef<DropdownMenuActions>(null);
  const claim = claimOf(value);
  const held = claim === null ? null : choiceId(claim);
  const searching = query.trim() !== "";
  const found = choices.filter((choice) => pickMatches(choice, query));
  const [first] = found;
  const pick = (choice: AgentChoice | undefined) => {
    const same = choice !== undefined && choiceId(choice) === held;
    if (!same && (choice !== undefined || claim !== null)) {
      save(pickValue(choice, viewer, DateTime.unsafeNow()));
    }
    actions.current?.close();
  };
  return (
    <DropdownMenu
      actionsRef={actions}
      defaultOpen={opened}
      modal={false}
      onOpenChange={(next) => {
        if (!next) {
          setQuery("");
        }
      }}
    >
      <DropdownMenuTrigger
        className={lane}
        data-cell={cell}
        data-design={design}
      >
        {children}
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        className="max-h-80 w-60 overflow-y-auto"
        keepMounted
        sideOffset={4}
      >
        <PickerSearch
          label="Agent, captain or project…"
          onChange={setQuery}
          onSubmit={() => pick(first)}
          value={query}
        />
        {searching ? null : (
          <>
            <DropdownMenuCheckboxItem
              checked={claim === null}
              onCheckedChange={() => pick(undefined)}
            >
              <span className="flex min-w-0 flex-1 items-center gap-2">
                Automatic
                <span className="ml-auto text-ink-muted text-xs">No agent</span>
              </span>
            </DropdownMenuCheckboxItem>
            <DropdownMenuSeparator />
            {directory.isPending ? (
              <DropdownMenuItem disabled>Loading agents…</DropdownMenuItem>
            ) : null}
            {pickGroups(choices).map((group) => (
              <AgentPickGroup
                group={group}
                held={held}
                key={group.id}
                onPick={pick}
              />
            ))}
          </>
        )}
        {searching && found.length === 0 ? (
          <DropdownMenuItem disabled>No matches</DropdownMenuItem>
        ) : null}
        {searching
          ? found.map((choice) => (
              <AgentPickItem
                checked={choiceId(choice) === held}
                choice={choice}
                key={choiceId(choice)}
                onPick={pick}
              />
            ))
          : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
