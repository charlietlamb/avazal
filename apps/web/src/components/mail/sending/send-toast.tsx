import { Kbd } from "@avazal/ui/components/kbd";
import { Toast } from "@avazal/ui/components/toast/toast";
import type { ToastVariant } from "@avazal/ui/components/toast/toast-variant-icon";
import { ClockIcon } from "@phosphor-icons/react";
import type { CSSProperties } from "react";
import { RetryCountdown } from "@/components/mail/sending/retry-countdown";
import {
  SEND_ACTION_LABELS,
  type SendToastAction,
  type SendToastView,
} from "@/mail/toasts/send-toast-view";

const VARIANT_OF = {
  busy: "loading",
  done: "success",
  problem: "error",
  scheduled: "info",
} satisfies Record<SendToastView["tone"], ToastVariant>;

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
    <Toast.Body variant={view.tone === "problem" ? "alert" : "status"}>
      <Toast.VariantIcon
        icon={view.tone === "scheduled" ? <ClockIcon /> : undefined}
        variant={VARIANT_OF[view.tone]}
      />
      <Toast.Text>
        <Toast.Title className="truncate">
          {view.retryAt ? (
            <RetryCountdown retryAt={view.retryAt} />
          ) : (
            view.title
          )}
        </Toast.Title>
      </Toast.Text>
      {view.undoable ? (
        <Toast.Action onClick={onUndo}>
          Undo
          <Kbd>Z</Kbd>
        </Toast.Action>
      ) : null}
      {view.sendNow && onSendNow ? (
        <Toast.Action onClick={onSendNow}>Send now</Toast.Action>
      ) : null}
      {action ? (
        <Toast.Action onClick={() => onAction(action)}>
          {SEND_ACTION_LABELS[action]}
        </Toast.Action>
      ) : null}
      {countdown ? (
        <span
          aria-hidden
          className="absolute inset-x-0 bottom-0 h-0.5 animate-undo-countdown bg-ink-faint"
          style={countdown as CSSProperties}
        />
      ) : null}
    </Toast.Body>
  );
}
