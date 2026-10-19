import type { ConnectFailure } from "@avazal/schema/errors";
import type { ErrorCopy, ErrorToast } from "@/errors/error-copy";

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
};

const copyFor = (code: string) =>
  (Object.hasOwn(CONNECT_COPY, code) ? CONNECT_COPY[code] : undefined) ??
  NOT_CONNECTED;

export const connectToast = (code: string): ErrorToast => {
  const copy = copyFor(code);
  return {
    id: `connect:${code}`,
    title: copy.title,
    description: copy.description ?? null,
    action: copy.action ?? null,
  };
};
