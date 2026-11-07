import { scheduledFor } from "@/mail/sending/schedule/schedule-label";
import type { TrackedSend } from "@/mail/sending/send-phase";

export type SendToastAction = "view" | "reconnect" | "openDraft" | "scheduled";

export interface SendToastView {
  readonly action: SendToastAction | null;
  readonly duration: number;
  readonly key: string;
  readonly progress: {
    readonly remainingMs: number;
    readonly totalMs: number;
  } | null;
  readonly retryAt: Date | null;
  readonly sendNow: boolean;
  readonly spinning: boolean;
  readonly title: string;
  readonly tone: "busy" | "done" | "scheduled" | "problem";
  readonly undoable: boolean;
}

const SETTLED_TOAST_MS = 4000;
const SCHEDULED_TOAST_MS = 8000;

const STICKY = Number.POSITIVE_INFINITY;

const busy = (title: string, key: string): SendToastView => ({
  action: null,
  duration: STICKY,
  key,
  progress: null,
  retryAt: null,
  sendNow: false,
  spinning: true,
  title,
  tone: "busy",
  undoable: false,
});

export const retryTitle = (retryAt: Date, now: number) => {
  const seconds = Math.ceil((retryAt.getTime() - now) / 1000);
  return seconds > 0
    ? `Gmail is busy. Retrying in ${seconds}s`
    : "Gmail is busy. Retrying now…";
};

export const sendToastView = (
  send: TrackedSend,
  now: number,
  timeZone: string
): SendToastView | null => {
  const { phase, recipient } = send;
  const sending = `Sending to ${recipient}…`;
  switch (phase._tag) {
    case "Scheduled":
      return {
        ...busy(
          `Sends ${scheduledFor(send.sendAt, new Date(now), timeZone)}`,
          "scheduled"
        ),
        action: "scheduled",
        duration: SCHEDULED_TOAST_MS,
        sendNow: true,
        spinning: false,
        tone: "scheduled",
      };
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
      return {
        ...busy(
          retryTitle(phase.retryAt, now),
          `retrying:${phase.retryAt.getTime()}`
        ),
        retryAt: phase.retryAt,
      };
    case "Sent":
      return {
        ...busy(`Sent to ${recipient}`, "sent"),
        action: send.origin.kind === "reply" ? "view" : null,
        duration: SETTLED_TOAST_MS,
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
  scheduled: "View",
};

export const noticeView = (
  title: string,
  action: SendToastAction | null
): SendToastView => ({
  ...busy(title, "notice"),
  action,
  duration: SETTLED_TOAST_MS,
  spinning: false,
  tone: "done",
});
