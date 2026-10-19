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
  wrong_account: {
    title: "That's a different Google account",
    description:
      "Nothing changed. Try again and pick the account you connected to Avazal.",
    action: "updatePermissions",
  },
};

const PERMISSION_COPY: Readonly<Record<string, ErrorCopy>> = {
  access_denied: {
    title: "Postmaster access wasn't granted",
    description: "Mail keeps working. Give access when you want Gmail's data.",
    action: "updatePermissions",
  },
};

export const permissionToast = (code: string): ErrorToast => {
  const copy =
    (Object.hasOwn(PERMISSION_COPY, code)
      ? PERMISSION_COPY[code]
      : undefined) ?? copyFor(code);
  return {
    id: `permissions:${code}`,
    title: copy.title,
    description: copy.description ?? null,
    action: copy.action ?? null,
  };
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
