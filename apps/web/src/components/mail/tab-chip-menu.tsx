import type { ThreadDetail, ThreadRow } from "@avazal/schema/mail-ai";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@avazal/ui/components/dropdown-menu";
import { cn } from "@avazal/ui/lib/utils";
import { ChevronIcon, DoneIcon } from "@/components/mail/nav-icons";
import { TabDot } from "@/components/mail/tab-dot";
import { senderName } from "@/mail/addresses";
import { useMailActions } from "@/mail/mail-actions";
import { MOVE_TARGETS, TABS } from "@/mail/tabs";
import { useMailUiDispatch, useMailUiSelect } from "@/mail/use-mail-ui";
import { useMoveToast } from "@/mail/use-move-toast";
import { useRunCommand } from "@/mail/use-run-command";

const ITEM =
  "h-[30px] min-h-0 gap-2 rounded-[5px] px-2 py-0 font-medium text-[13px] text-ink-secondary leading-4 data-highlighted:bg-chip data-highlighted:text-ink";
const SHORTCUT = "font-normal text-[11px] text-ink-subtle leading-[14px]";
const NOTE =
  "flex items-center px-2 text-[11px] text-ink-subtle leading-[14px]";

const CHIP =
  "mx-2 flex h-6 items-center gap-1.5 rounded-[5px] bg-chip pr-1.5 pl-2 font-medium text-ink text-xs leading-4 [&_svg]:text-ink-faint";

function ChipFace({ row }: { readonly row: ThreadRow }) {
  return (
    <>
      <TabDot tab={row.tab} />
      {TABS[row.tab].label}
      <ChevronIcon />
    </>
  );
}

export function TabChipMenu({
  detail,
  row,
}: {
  readonly detail: ThreadDetail | null;
  readonly row: ThreadRow | null;
}) {
  if (row === null) {
    return null;
  }
  return detail === null ? (
    <span className={CHIP} data-design="tab-chip">
      <ChipFace row={row} />
    </span>
  ) : (
    <MoveMenu detail={detail} />
  );
}

function MoveMenu({ detail }: { readonly detail: ThreadDetail }) {
  const { setOverride, overridePending } = useMailActions();
  const open = useMailUiSelect((state) => state.overlay === "move");
  const dispatch = useMailUiDispatch();
  const move = useMoveToast();
  const run = useRunCommand();
  const { thread, sender } = detail;
  const name = senderName(thread.from, thread.fromEmail);
  return (
    <DropdownMenu
      onOpenChange={(next) =>
        dispatch({ type: "overlay", overlay: next ? "move" : "none" })
      }
      open={open}
    >
      <DropdownMenuTrigger
        aria-label={`Sorted as ${TABS[thread.tab].label}. Move mail from ${name}`}
        className={cn(
          CHIP,
          "cursor-pointer outline-none transition-colors hover:bg-selected focus-visible:ring-2 focus-visible:ring-ring/30 data-popup-open:bg-selected data-popup-open:[&_svg]:rotate-180"
        )}
        data-design="tab-chip"
        disabled={overridePending}
      >
        <ChipFace row={thread} />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        className="w-58 rounded-md border-[0.5px] border-edge bg-raised p-1 shadow-floating"
        data-design="menu"
        onKeyDown={(event) => {
          const tab = MOVE_TARGETS[Number(event.key) - 1];
          if (tab !== undefined) {
            event.preventDefault();
            dispatch({ type: "overlay", overlay: "none" });
            move(thread, sender.override, tab);
          }
        }}
      >
        <DropdownMenuGroup>
          <p className={cn(NOTE, "h-6 font-medium")}>Move to</p>
          {MOVE_TARGETS.map((tab, index) => (
            <DropdownMenuItem
              className={cn(ITEM, tab === thread.tab && "bg-chip text-ink")}
              key={tab}
              onClick={() => move(thread, sender.override, tab)}
            >
              <TabDot tab={tab} />
              <span className="flex-1">{TABS[tab].label}</span>
              {tab === thread.tab ? (
                <DoneIcon className="text-ink-muted" />
              ) : null}
              <span className={SHORTCUT}>{index + 1}</span>
            </DropdownMenuItem>
          ))}
        </DropdownMenuGroup>
        <DropdownMenuSeparator className="mx-0 h-[0.5px] bg-border" />
        <DropdownMenuItem className={ITEM} onClick={() => run("thread.done")}>
          <DoneIcon className="text-ink-muted" />
          <span className="flex-1">Done</span>
          <span className={SHORTCUT}>E</span>
        </DropdownMenuItem>
        {sender.override ? (
          <DropdownMenuItem
            className={ITEM}
            onClick={() => setOverride(detail.thread, null)}
          >
            <span className="size-3" />
            <span className="flex-1">Let Avazal decide</span>
          </DropdownMenuItem>
        ) : null}
        <p className={cn(NOTE, "h-7")}>Learns from your moves</p>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
