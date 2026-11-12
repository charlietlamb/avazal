import { MAX_SMART_LABELS } from "@avazal/schema/mail/ai";
import type { AppError, AppErrorTag } from "@/errors/app-error";

export type ErrorAction =
  | "retry"
  | "connect"
  | "reconnect"
  | "signIn"
  | "fixSendingHealth"
  | "updatePermissions";

export interface ErrorCopy {
  readonly action?: ErrorAction;
  readonly description?: string;
  readonly title: string;
}

export const ACTION_LABELS: Record<ErrorAction, string> = {
  retry: "Try again",
  connect: "Connect Gmail",
  reconnect: "Reconnect Gmail",
  signIn: "Sign in again",
  fixSendingHealth: "Open Sending health",
  updatePermissions: "Give access",
};

const UNREACHABLE: ErrorCopy = {
  title: "Can't reach Avazal",
  description: "Check your connection and try again.",
  action: "retry",
};

const ERROR_COPY: Record<AppErrorTag, ErrorCopy> = {
  Unauthorized: {
    title: "You're signed out",
    description: "Sign in again to pick up where you left off.",
    action: "signIn",
  },
  Forbidden: {
    title: "You don't have access to this",
    description: "Ask a workspace owner or admin.",
  },
  NotFound: { title: "This isn't here anymore" },
  BadRequest: {
    title: "That didn't go through",
    description: "Check what you entered and try again.",
  },
  Conflict: {
    title: "This changed somewhere else",
    description: "Try again with the latest version.",
    action: "retry",
  },
  NoOrganization: {
    title: "Your account has no workspace",
    description: "Sign in again, or ask a teammate to invite you.",
    action: "signIn",
  },
  AccessPending: {
    title: "Your workspace is on the waitlist",
    description: "You'll get in as soon as it's approved.",
  },
  ReconnectRequired: {
    title: "Gmail needs reconnecting",
    description: "Avazal lost access to your Gmail.",
    action: "reconnect",
  },
  NoMailbox: {
    title: "Connect Gmail first",
    description: "Avazal needs a mailbox to read and send mail.",
    action: "connect",
  },
  AlreadySent: {
    title: "Too late to undo",
    description: "This email already went out.",
  },
  InvalidSendTime: {
    title: "Pick another time",
    description: "Scheduled mail can go out any time in the next year.",
  },
  InvalidSender: {
    title: "Gmail won't send from that address",
    description: "Pick one of your Gmail send-as addresses.",
  },
  AttachmentsTooLarge: {
    title: "Attachments are too large",
    description:
      "Gmail sends up to 25 MB per email. Remove a file and try again.",
  },
  InvalidAttachment: {
    title: "An attachment didn't upload",
    description: "Remove it and attach it again.",
  },
  InvalidRecipients: {
    title: "Some addresses can't receive mail",
    description: "Check the recipients and try again.",
  },
  RateLimited: {
    title: "Gmail is busy",
    description: "Wait a moment, then try again.",
    action: "retry",
  },
  Network: UNREACHABLE,
  ServerUnreachable: UNREACHABLE,
  ServerError: {
    title: "Something went wrong on our side",
    description: "Try again in a moment.",
    action: "retry",
  },
  LabelLimitReached: {
    title: `You have ${MAX_SMART_LABELS} labels`,
    description: "Delete one to add another.",
  },
  LabelNameTaken: {
    title: "You already have a label with this name",
    description: "Choose another name.",
  },
  DomainIneligible: {
    title: "This domain can't be opened up",
    description: "Invite people by email instead.",
  },
  DomainTaken: {
    title: "Another workspace already uses this domain",
  },
  RecipientSuppressed: {
    title: "That address bounced before",
    description: "The address doesn't exist. Remove it and send again.",
  },
  SenderAuthFailing: {
    title: "Receivers would reject this",
    description: "Your domain fails DMARC. Fix SPF or DKIM first.",
    action: "fixSendingHealth",
  },
  SendLimitReached: {
    title: "You've hit Gmail's sending limit",
    description: "Google Workspace limits how much you send in 24 hours.",
  },
  AttachmentBlocked: {
    title: "Gmail blocks this attachment",
    description: "Share it as a Drive link instead.",
  },
  PermissionRequired: {
    title: "Avazal needs permission to read Google Postmaster",
    description: "Give access, then try again.",
    action: "updatePermissions",
  },
  SendNeedsConfirmation: {
    title: "Check this before it goes",
    description: "Something in this email could stop it arriving.",
  },
  ChatRejected: { title: "That didn't go through" },
  Unknown: { title: "Something went wrong", action: "retry" },
};

export interface InlineErrorCopy {
  readonly action: ErrorAction;
  readonly title: string;
}

const titleOf = (error: AppError, copy: ErrorCopy) =>
  error._tag === "ChatRejected" ? (error.message ?? copy.title) : copy.title;

export const inlineErrorCopy = (error: AppError): InlineErrorCopy => {
  const copy = ERROR_COPY[error._tag];
  return { title: titleOf(error, copy), action: copy.action ?? "retry" };
};

export interface ErrorToast {
  readonly action: ErrorAction | null;
  readonly description: string | null;
  readonly details: string | null;
  readonly id: string;
  readonly title: string;
}

const describe = (error: AppError, copy: ErrorCopy) =>
  error._tag === "Unknown" && error.serverTag !== null
    ? (error.message ?? copy.description ?? null)
    : (copy.description ?? null);

const detailsOf = (error: AppError) => {
  const parts =
    error._tag === "Unknown"
      ? [error.serverTag ?? error.message, error.traceId]
      : [error._tag, error.traceId];
  return error.traceId === null && error._tag !== "Unknown"
    ? null
    : parts.filter((part) => part !== null).join(" · ") || null;
};

export const errorToast = (error: AppError): ErrorToast => {
  const copy = ERROR_COPY[error._tag];
  const title = titleOf(error, copy);
  return {
    id: `${error._tag}:${title}`,
    title,
    description: describe(error, copy),
    details: detailsOf(error),
    action: copy.action ?? null,
  };
};

export const CHANGE_REJECTED_TOAST: ErrorToast = {
  id: "change-rejected",
  title: "Gmail didn't accept that change",
  description: "We put it back to match Gmail.",
  details: null,
  action: null,
};
