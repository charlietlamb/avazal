import { Kbd } from "@avazal/ui/components/ui/kbd";
import { cn } from "@avazal/ui/lib/utils";
import type { CSSProperties } from "react";
import { RetryCountdown } from "@/components/mail/retry-countdown";
import { SendToastIcon } from "@/components/mail/send-toast-icon";
import {
  SEND_ACTION_LABELS,
  type SendToastAction,
  type SendToastView,
} from "@/mail/send-toast-view";

const BUTTON =
  "-my-0.5 inline-flex h-6 shrink-0 cursor-pointer items-center gap-1.5 rounded-sm px-2 font-medium text-xs transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-ring";

export function SendToast({
  onAction,
  onSendNow,
  onUndo,
  view,
}: {
  readonly onAction: (action: SendToastAction) => void;
  readonly onSendNow?: () => void;
  readonly onUndo: () => void;
  readonly view: SendToastView;
}) {
  const { action, progress } = view;
  const countdown = progress && {
    "--countdown-ms": `${progress.remainingMs}ms`,
    "--countdown-from": progress.remainingMs / progress.totalMs,
  };
  return (
    <div
      aria-live="polite"
      className="flex w-full min-w-0 items-center gap-2.5"
      role="status"
    >
      <SendToastIcon view={view} />
      <p className="min-w-0 flex-1 truncate font-medium text-[13px] text-ink leading-[18px]">
        {view.retryAt ? <RetryCountdown retryAt={view.retryAt} /> : view.title}
      </p>
      {view.undoable ? (
        <button
          className={cn(BUTTON, "bg-key/60 text-ink hover:bg-key")}
          onClick={onUndo}
          type="button"
        >
          Undo
          <Kbd variant="muted">Z</Kbd>
        </button>
      ) : null}
      {view.sendNow && onSendNow ? (
        <button
          className={cn(BUTTON, "bg-key/60 text-ink hover:bg-key")}
          onClick={onSendNow}
          type="button"
        >
          Send now
        </button>
      ) : null}
      {action ? (
        <button
          className={cn(BUTTON, "text-brand-text hover:bg-brand/8")}
          onClick={() => onAction(action)}
          type="button"
        >
          {SEND_ACTION_LABELS[action]}
        </button>
      ) : null}
      {countdown ? (
        <span
          aria-hidden
          className="absolute inset-x-0 bottom-0 h-0.5 animate-undo-countdown bg-brand/70"
          style={countdown as CSSProperties}
        />
      ) : null}
    </div>
  );
}
