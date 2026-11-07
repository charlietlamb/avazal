import type { ConnectFailure } from "@avazal/schema/errors";
import type { Capability } from "@avazal/schema/mail/sending/deliverability";
import type { ErrorCopy, ErrorToast } from "@/errors/error-copy";

const toastOf = (id: string, copy: ErrorCopy): ErrorToast => ({
  id,
  title: copy.title,
  description: copy.description ?? null,
  details: null,
  action: copy.action ?? null,
});

const lookup = (copies: Readonly<Record<string, ErrorCopy>>, code: string) =>
  Object.hasOwn(copies, code) ? copies[code] : undefined;

const NOT_CONNECTED: ErrorCopy = {
  title: "Gmail couldn't be connected",
  description: "Try connecting again.",
  action: "connect",
};

const CONNECT_COPY: Record<ConnectFailure, ErrorCopy> &
  Readonly<Record<string, ErrorCopy>> = {
  no_organization: {
    title: "Your account has no workspace",
    description: "Sign in again, or ask a teammate to invite you.",
    action: "signIn",
  },
  mailbox_not_created: {
    title: "Gmail connected, but setup failed",
    description: "Try connecting again.",
    action: "connect",
  },
  access_denied: {
    title: "Gmail access wasn't granted",
    description: "Allow access when Google asks to connect your inbox.",
    action: "connect",
  },
  account_already_linked_to_different_user: {
    title: "This Gmail belongs to another Avazal account",
    description: "Sign in with that account, or connect a different Gmail.",
  },
  unable_to_link_account: NOT_CONNECTED,
  slack_guest: {
    title: "Slack guest accounts can't connect to Avazal yet",
    description: "Connect a full member Slack account instead.",
  },
  wrong_account: {
    title: "That's a different Google account",
    description:
      "Nothing changed. Try again and pick the account you connected to Avazal.",
    action: "updatePermissions",
  },
};

const DENIED_COPY: Record<Capability, ErrorCopy> = {
  mail: CONNECT_COPY.access_denied,
  postmaster: {
    title: "Postmaster access wasn't granted",
    description: "Mail keeps working. Give access when you want Gmail's data.",
    action: "updatePermissions",
  },
  calendar: {
    title: "Calendar access wasn't granted",
    description: "Mail keeps working. Connect Calendar when you're ready.",
  },
};

export const permissionToast = (
  code: string,
  capability: Capability
): ErrorToast => {
  const copy =
    code === "access_denied" ? DENIED_COPY[capability] : copyFor(code);
  return toastOf(
    capability === "postmaster"
      ? `permissions:${code}`
      : `permissions:${capability}:${code}`,
    copy
  );
};

const copyFor = (code: string) => lookup(CONNECT_COPY, code) ?? NOT_CONNECTED;

export const connectToast = (code: string): ErrorToast =>
  toastOf(`connect:${code}`, copyFor(code));

const SIGN_IN_RETRY: ErrorCopy = {
  title: "Google sign-in didn't finish",
  description: "It took too long or started in another tab. Sign in again.",
  action: "retry",
};

const SIGN_IN_COPY: Readonly<Record<string, ErrorCopy>> = {
  access_denied: {
    title: "Google sign-in was cancelled",
    description: "Sign in again when you're ready.",
    action: "retry",
  },
  state_mismatch: SIGN_IN_RETRY,
  state_not_found: SIGN_IN_RETRY,
  state_invalid: SIGN_IN_RETRY,
  please_restart_the_process: SIGN_IN_RETRY,
};

const SIGN_IN_FAILED: ErrorCopy = {
  title: "Couldn't sign you in with Google",
  description: "Try again in a moment.",
  action: "retry",
};

export const signInToast = (code: string): ErrorToast =>
  toastOf(`sign-in:${code}`, lookup(SIGN_IN_COPY, code) ?? SIGN_IN_FAILED);

const chatConnectCopy = (code: string, label: string): ErrorCopy => {
  switch (code) {
    case "no_organization":
      return CONNECT_COPY.no_organization;
    case "slack_guest":
      return CONNECT_COPY.slack_guest;
    case "access_denied":
      return {
        title: `${label} access wasn't granted`,
        description: `Allow access when ${label} asks to connect your workspace.`,
        action: "retry",
      };
    case "account_already_linked_to_different_user":
      return {
        title: `This ${label} account belongs to another Avazal account`,
        description: `Sign in with that account, or connect a different ${label} account.`,
      };
    default:
      return {
        title: `${label} couldn't be connected`,
        description: "Try connecting again.",
        action: "retry",
      };
  }
};

export const chatConnectToast = (code: string, label: string): ErrorToast =>
  toastOf(`chat-connect:${code}`, chatConnectCopy(code, label));
