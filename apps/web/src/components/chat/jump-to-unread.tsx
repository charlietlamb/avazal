import { chatClock } from "@/chat/chat-time";
import { JumpUpIcon } from "@/components/chat/chat-icons";

export function JumpToUnread({
  count,
  onJump,
  onMarkRead,
  since,
}: {
  readonly count: number;
  readonly onJump: () => void;
  readonly onMarkRead: () => void;
  readonly since: Date;
}) {
  return (
    <div className="pointer-events-none absolute inset-x-0 top-2 z-10 flex justify-center">
      <div className="pointer-events-auto flex h-7.5 items-center gap-2.5 rounded-full border-edge border-thin bg-raised pr-1.5 pl-3 shadow-floating">
        <button
          className="flex items-center gap-2.5 font-medium text-ink text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring/30"
          onClick={onJump}
          type="button"
        >
          <JumpUpIcon className="text-ink-secondary" />
          {count === 1 ? "1 new message" : `${count} new messages`} since{" "}
          {chatClock(since)}
        </button>
        <button
          className="flex h-5.5 items-center rounded-full bg-chip px-2 font-medium text-2xs text-ink-secondary leading-3.5 outline-none hover:text-ink focus-visible:ring-2 focus-visible:ring-ring/30"
          onClick={onMarkRead}
          type="button"
        >
          Mark read
        </button>
      </div>
    </div>
  );
}
