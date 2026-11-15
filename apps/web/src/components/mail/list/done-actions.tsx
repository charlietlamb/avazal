import { List } from "@avazal/ui/components/list/list";
import { FOCUS_RING } from "@avazal/ui/lib/keyboard/focus";
import { cn } from "@avazal/ui/lib/utils";
import { DoneIcon, OpenIcon } from "@/components/icons/app-icons";
import { useRunCommand } from "@/mail/commands/use-run-command";
import { useMailNavigate } from "@/mail/state/mail-navigation";
import { useMailUiDispatch } from "@/mail/state/use-mail-ui";

export function DoneActions({ id }: { readonly id: string }) {
  const dispatch = useMailUiDispatch();
  const run = useRunCommand();
  const navigate = useMailNavigate();
  return (
    <List.Actions className="-mr-1.5 h-6 gap-0.5" data-design="row-actions">
      <button
        aria-keyshortcuts="E"
        className={cn(
          "flex h-6 items-center gap-1.5 rounded-item bg-chip px-1.5 font-medium text-ink text-xs leading-4 outline-none hover:bg-selected",
          FOCUS_RING
        )}
        onClick={() => {
          dispatch({ type: "cursor", id });
          run("thread.done");
        }}
        type="button"
      >
        <DoneIcon className="text-ink" />
        Done
        <span className="flex h-3.5 min-w-3.5 items-center justify-center rounded-xs bg-selected px-0.75 font-medium text-3xs text-ink-muted leading-3">
          E
        </span>
      </button>
      <button
        aria-label="Open in a tab"
        className={cn(
          "flex size-6 shrink-0 items-center justify-center rounded-item text-icon outline-none hover:bg-alpha-4",
          FOCUS_RING
        )}
        onClick={() => navigate({ thread: id })}
        type="button"
      >
        <OpenIcon />
      </button>
    </List.Actions>
  );
}
