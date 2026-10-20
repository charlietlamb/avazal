import type { Capability } from "@avazal/schema/deliverability";
import { notifyError } from "@avazal/ui/lib/notify";
import { type AppError, toAppError } from "@/errors/app-error";
import {
  ACTION_LABELS,
  type ErrorAction,
  type ErrorToast,
  errorToast,
} from "@/errors/error-copy";
import { connectGmail, signInWithGoogle, signOut } from "@/lib/auth-client";
import { updatePermissions } from "@/settings/update-permissions";

export const startGmailConnect = () => {
  connectGmail().catch((error: unknown) =>
    toastAppError(toAppError(error), startGmailConnect)
  );
};

export const startGoogleSignIn = () => {
  signInWithGoogle().catch((error: unknown) =>
    toastAppError(toAppError(error), startGoogleSignIn)
  );
};

export const startSignOut = () => {
  signOut().catch((error: unknown) =>
    toastAppError(toAppError(error), startSignOut)
  );
};

export const startSwitchAccount = () => {
  signOut(`${window.location.pathname}${window.location.search}`).catch(
    (error: unknown) => toastAppError(toAppError(error), startSwitchAccount)
  );
};

export const startPermissionUpdate = (
  capability: Capability,
  accountId?: string
) => {
  updatePermissions(capability, accountId).catch((error: unknown) =>
    toastAppError(toAppError(error), () =>
      startPermissionUpdate(capability, accountId)
    )
  );
};

const ACTIONS: Record<Exclude<ErrorAction, "retry">, () => void> = {
  connect: startGmailConnect,
  reconnect: startGmailConnect,
  signIn: () => window.location.reload(),
  fixSendingHealth: () => window.location.assign("/settings/sending-health"),
  updatePermissions: () => startPermissionUpdate("postmaster"),
};

export const errorActionRun = (
  action: ErrorAction | null,
  retry?: () => void
) => {
  if (action === "retry") {
    return retry;
  }
  return action === null ? undefined : ACTIONS[action];
};

export const presentToast = (shown: ErrorToast, retry?: () => void) => {
  if (shown.details) {
    console.error(`${shown.title} (${shown.details})`);
  }
  const run = errorActionRun(shown.action, retry);
  notifyError({
    id: shown.id,
    title: shown.title,
    description: shown.description ?? undefined,
    action:
      run && shown.action
        ? { label: ACTION_LABELS[shown.action], onClick: run }
        : undefined,
  });
};

export const toastAppError = (error: AppError, retry?: () => void) =>
  presentToast(errorToast(error), retry);
