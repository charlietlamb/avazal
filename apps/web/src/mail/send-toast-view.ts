import type { TrackedSend } from "@/mail/send-phase";

export type SendToastAction = "view" | "reconnect" | "openDraft";

export interface SendToastView {
  readonly action: SendToastAction | null;
  readonly duration: number;
  readonly key: string;
  readonly progress: {
    readonly remainingMs: number;
    readonly totalMs: number;
  } | null;
  readonly spinning: boolean;
  readonly title: string;
  readonly tone: "busy" | "done" | "problem";
  readonly undoable: boolean;
}

const SENT_TOAST_MS = 4000;

const STICKY = Number.POSITIVE_INFINITY;

const busy = (title: string, key: string): SendToastView => ({
  action: null,
  duration: STICKY,
  key,
  progress: null,
  spinning: true,
  title,
  tone: "busy",
  undoable: false,
});

const secondsUntil = (at: Date, now: number) =>
  Math.max(1, Math.ceil((at.getTime() - now) / 1000));

export const sendToastView = (
  send: TrackedSend,
  now: number
): SendToastView | null => {
  const { phase, recipient } = send;
  const sending = `Sending to ${recipient}…`;
  switch (phase._tag) {
    case "Undoable": {
      const remainingMs = send.undoUntil.getTime() - now;
      if (remainingMs <= 0) {
        return busy(sending, "sending");
      }
      return {
        ...busy(sending, "undo"),
        progress: {
          remainingMs,
          totalMs: Math.max(
            remainingMs,
            send.undoUntil.getTime() - send.acceptedAt.getTime()
          ),
        },
        undoable: true,
      };
    }
    case "Sending":
      return busy(sending, "sending");
    case "Retrying":
      return busy(
        `Gmail is busy. Retrying in ${secondsUntil(phase.retryAt, now)}s`,
        `retrying:${phase.retryAt.getTime()}`
      );
    case "Sent":
      return {
        ...busy(`Sent to ${recipient}`, "sent"),
        action: send.origin.kind === "reply" ? "view" : null,
        duration: SENT_TOAST_MS,
        spinning: false,
        tone: "done",
      };
    case "Failed":
      return phase.reconnect
        ? {
            ...busy("Not sent. Reconnect Gmail", "reconnect"),
            action: "reconnect",
            spinning: false,
            tone: "problem",
          }
        : {
            ...busy(`Couldn't send to ${recipient}`, "failed"),
            action: "openDraft",
            spinning: false,
            tone: "problem",
          };
    default:
      return null;
  }
};

export const SEND_ACTION_LABELS: Record<SendToastAction, string> = {
  view: "View",
  reconnect: "Reconnect",
  openDraft: "Open draft",
};
