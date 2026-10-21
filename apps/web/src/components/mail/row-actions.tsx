import { cn } from "@avazal/ui/lib/utils";
import { DoneIcon, OpenIcon } from "@/components/mail/nav-icons";
import { useMailActions } from "@/mail/mail-actions";
import { useMailNavigate } from "@/mail/mail-navigation";
import { useMailUiDispatch } from "@/mail/use-mail-ui";
import { useRunCommand } from "@/mail/use-run-command";

const DONE =
  "flex h-6 items-center gap-1.5 rounded-[5px] bg-chip px-1.5 font-medium text-ink text-xs leading-4";
const OPEN =
  "flex size-6 shrink-0 items-center justify-center rounded-[5px] text-icon";
const KEY =
  "flex h-3.5 min-w-3.5 items-center justify-center rounded-[3px] bg-selected px-[3px] font-medium text-[10px] text-ink-muted leading-3";

function Faces() {
  return (
    <>
      <DoneIcon className="text-ink" />
      Done
      <span className={KEY}>E</span>
    </>
  );
}

export function RowActionsSpace() {
  return (
    <span
      aria-hidden
      className="invisible -mr-1.5 hidden shrink-0 items-center gap-0.5 group-hover/item:flex group-has-[[data-cursor]]/item:flex"
    >
      <span className={DONE}>
        <Faces />
      </span>
      <span className={OPEN}>
        <OpenIcon />
      </span>
    </span>
  );
}

export function RowActions({ id }: { readonly id: string }) {
  const dispatch = useMailUiDispatch();
  const run = useRunCommand();
  const navigate = useMailNavigate();
  return (
    <span
      className="absolute top-1.5 right-1.5 hidden h-6 items-center gap-0.5 group-hover/item:flex group-has-[[data-cursor]]/item:flex"
      data-design="row-actions"
    >
      <button
        aria-keyshortcuts="E"
        className={cn(
          DONE,
          "outline-none hover:bg-selected focus-visible:ring-2 focus-visible:ring-ring/30"
        )}
        onClick={() => {
          dispatch({ type: "cursor", id });
          run("thread.done");
        }}
        type="button"
      >
        <Faces />
      </button>
      <button
        aria-label="Open in a tab"
        className={cn(
          OPEN,
          "outline-none hover:bg-alpha-4 focus-visible:ring-2 focus-visible:ring-ring/30"
        )}
        onClick={() => navigate({ thread: id })}
        type="button"
      >
        <OpenIcon />
      </button>
    </span>
  );
}

const NOT_SPAM =
  "flex h-6 items-center rounded-[5px] bg-selected px-2 font-medium text-ink text-xs leading-4";

export function RescueActionsSpace() {
  return (
    <span
      aria-hidden
      className="invisible hidden shrink-0 group-hover/item:flex group-has-[[data-focused]]/item:flex"
    >
      <span className={NOT_SPAM}>Not spam</span>
    </span>
  );
}

export function RescueActions({ id }: { readonly id: string }) {
  const { act } = useMailActions();
  return (
    <span
      className="absolute top-1.5 right-1.5 hidden h-6 items-center group-hover/item:flex group-has-[[data-focused]]/item:flex"
      data-design="row-actions"
    >
      <button
        className={cn(
          NOT_SPAM,
          "outline-none hover:bg-chip focus-visible:ring-2 focus-visible:ring-ring/30"
        )}
        onClick={() => act(id, "notSpam")}
        type="button"
      >
        Not spam
      </button>
    </span>
  );
}
