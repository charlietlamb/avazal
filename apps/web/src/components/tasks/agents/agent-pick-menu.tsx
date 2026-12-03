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
import { MENU_HINT } from "@avazal/ui/lib/popup";
import { type ReactNode, useRef, useState } from "react";
import { AgentPickGroup } from "@/components/tasks/agents/agent-pick-group";
import { AgentPickItem } from "@/components/tasks/agents/agent-pick-item";
import { choiceId } from "@/tasks/agents/agent-claim";
import { pickGroups, pickMatches } from "@/tasks/agents/agent-pick";
import { useAgentDirectory } from "@/tasks/agents/use-agent-directory";

export function AgentPickMenu({
  children,
  held,
  onOpenChange,
  onPick,
  open,
}: {
  readonly children: ReactNode;
  readonly held: string | null;
  readonly onOpenChange: (open: boolean) => void;
  readonly onPick: (choice: AgentChoice | null) => void;
  readonly open: boolean;
}) {
  const directory = useAgentDirectory();
  const choices = directory.isError ? [] : (directory.data ?? []);
  const [query, setQuery] = useState("");
  const actions = useRef<DropdownMenuActions>(null);
  const menu = useRef<HTMLDivElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const searching = query.trim() !== "";
  const found = choices.filter((choice) => pickMatches(choice, query));
  const [first] = found;
  const empty = choices.length === 0 ? "No agents available" : "No matches";
  const pick = (choice: AgentChoice | null) => {
    onPick(choice);
    actions.current?.close();
  };
  return (
    <DropdownMenu
      actionsRef={actions}
      modal={false}
      onOpenChange={(next) => {
        onOpenChange(next);
        if (!next) {
          setQuery("");
        }
      }}
      open={open}
    >
      <DropdownMenuTrigger
        aria-label="Choose agent"
        className="flex h-8 w-full min-w-0 items-center gap-2 rounded-[6px] bg-alpha-8 px-2.25 text-left outline-none ring-1 ring-border ring-inset hover:bg-selected focus-visible:ring-line-strong data-popup-open:bg-selected"
        ref={trigger}
      >
        {children}
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        anchor={trigger}
        className="max-h-80 w-60 overflow-y-auto"
        finalFocus={() => {
          const document = menu.current?.ownerDocument;
          const focused = document?.activeElement;
          if (
            focused === document?.body ||
            menu.current?.contains(focused ?? null)
          ) {
            return trigger.current;
          }
          return false;
        }}
        keepMounted
        ref={menu}
        sideOffset={4}
      >
        <PickerSearch
          inputRef={search}
          label="Agent, captain or project…"
          onChange={setQuery}
          onSubmit={() => {
            if (first !== undefined) {
              pick(first);
            }
          }}
          value={query}
        />
        {searching ? null : (
          <>
            <DropdownMenuCheckboxItem
              checked={held === null}
              onCheckedChange={() => pick(null)}
            >
              <span className="flex min-w-0 flex-1 items-center gap-2">
                Automatic
                <span className="ml-auto text-ink-muted text-xs">No agent</span>
              </span>
            </DropdownMenuCheckboxItem>
            <DropdownMenuSeparator />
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
        {directory.isError && !directory.isFetching ? (
          <DropdownMenuItem
            closeOnClick={false}
            onClick={() => {
              directory.refetch().catch(() => undefined);
              requestAnimationFrame(() => search.current?.focus());
            }}
          >
            Couldn’t load agents
            <span className={MENU_HINT}>Retry</span>
          </DropdownMenuItem>
        ) : null}
        {directory.isPending || (directory.isError && directory.isFetching) ? (
          <DropdownMenuItem disabled>
            <span role="status">Loading agents…</span>
          </DropdownMenuItem>
        ) : null}
        {directory.isSuccess && found.length === 0 ? (
          <DropdownMenuItem disabled>
            <span role="status">{empty}</span>
          </DropdownMenuItem>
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
