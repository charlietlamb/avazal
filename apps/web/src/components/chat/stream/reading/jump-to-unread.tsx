import { Kbd } from "@avazal/ui/components/kbd";
import { plural } from "@avazal/ui/lib/text/plural";
import { cn } from "@avazal/ui/lib/utils";
import { stampTime } from "@/chat/chat-time";
import { JumpUpIcon } from "@/components/chat/chat-icons";
import { useChatDirectory } from "@/components/chat/shell/chat-context";

const FOCUS = "outline-none focus-visible:ring-2 focus-visible:ring-brand-key";

export function JumpToUnread({
  count,
  hidden,
  onJump,
  onMarkRead,
  since,
}: {
  readonly count: number;
  readonly hidden: boolean;
  readonly onJump: () => void;
  readonly onMarkRead: () => void;
  readonly since: Date;
}) {
  const { now } = useChatDirectory();
  return (
    <div
      className="pointer-events-none sticky top-0 z-20 h-0 shrink-0"
      inert={hidden}
    >
      <div
        className={cn(
          "@container/unread pointer-events-none flex justify-center px-3 py-2 transition-[opacity,visibility,translate] duration-enter ease-out motion-reduce:transition-[opacity,visibility]",
          hidden && "invisible -translate-y-1 opacity-0 duration-exit"
        )}
      >
        <div className="pointer-events-auto flex h-8 items-center gap-0.5 rounded-full bg-brand pr-1 pl-3 text-primary-foreground shadow-floating ring-1 ring-brand-key ring-inset">
          <button
            className={cn(
              "flex h-6 items-center rounded-full font-medium text-label leading-4",
              FOCUS
            )}
            onClick={onJump}
            type="button"
          >
            <JumpUpIcon />
            <span className="pr-2 pl-1.5">
              {plural(count, "new message")}
              <span className="@max-sm/unread:hidden">
                {" "}
                since {stampTime(since, now)}
              </span>
            </span>
          </button>
          <span className="h-3.5 w-px shrink-0 bg-brand-key" />
          <button
            className={cn(
              "flex h-6 items-center gap-1.5 rounded-full pr-1.5 pl-2.5 font-medium text-primary-foreground/85 text-xs hover:bg-brand-key",
              FOCUS
            )}
            onClick={onMarkRead}
            type="button"
          >
            Mark as read
            <Kbd
              className="h-4.5 w-auto min-w-4.5 rounded-tile px-1.25 text-primary-foreground"
              variant="brand"
            >
              Esc
            </Kbd>
          </button>
        </div>
      </div>
    </div>
  );
}
