import { notifyError } from "@avazal/ui/lib/notify";
import { type AppError, toAppError } from "@/errors/app-error";
import {
  ACTION_LABELS,
  type ErrorAction,
  type ErrorToast,
  errorToast,
} from "@/errors/error-copy";
import { connectGmail } from "@/lib/auth-client";

export const startGmailConnect = () => {
  connectGmail().catch((error: unknown) =>
    toastAppError(toAppError(error), startGmailConnect)
  );
};

const ACTIONS: Record<Exclude<ErrorAction, "retry">, () => void> = {
  connect: startGmailConnect,
  reconnect: startGmailConnect,
  signIn: () => window.location.reload(),
  fixSendingHealth: () => window.location.assign("/settings/sending-health"),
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
  presentToast(errorToast(error, import.meta.env.DEV), retry);
