import type { ChatProviderId } from "@avazal/schema/chat/ids";
import type { Capability } from "@avazal/schema/providers/capability";
import { notifyError } from "@avazal/ui/lib/notifications/notify";
import { connectChat } from "@/chat/connect/connect-chat";
import { type AppError, toAppError } from "@/errors/app-error";
import {
  ACTION_LABELS,
  type ErrorAction,
  type ErrorToast,
  errorToast,
} from "@/errors/error-copy";
import { connectGmail } from "@/lib/auth/auth-linking";
import {
  addAccount,
  signInWithGoogle,
  signOut,
  signOutAll,
  switchAccount,
  switchWorkspace,
} from "@/lib/auth/auth-session-actions";
import { updatePermissions } from "@/settings/members/update-permissions";

const attempt = (task: () => Promise<unknown>) => {
  const run = () => {
    task().catch((error: unknown) => toastAppError(toAppError(error), run));
  };
  return run;
};

export const startGmailConnect = attempt(() => connectGmail());

export const startGmailConnectTo = (callbackPath: string) =>
  attempt(() => connectGmail(callbackPath))();

export const startChatConnect = (
  providerId: ChatProviderId,
  callbackPath?: string
) => attempt(() => connectChat(providerId, callbackPath))();

export const startGoogleSignIn = attempt(() => signInWithGoogle());

export const startAddAccount = attempt(addAccount);

export const startSwitchAccount = (sessionToken: string) =>
  attempt(() => switchAccount(sessionToken))();

export const startSwitchWorkspace = (organizationId: string) =>
  attempt(() => switchWorkspace(organizationId))();

export const startSignOut = attempt(() => signOut());

export const startSignOutAll = attempt(signOutAll);

export const startPermissionUpdate = (
  capability: Capability,
  accountId?: string
) => attempt(() => updatePermissions(capability, accountId))();

const ACTIONS: Record<Exclude<ErrorAction, "retry">, () => void> = {
  connect: startGmailConnect,
  reconnect: startGmailConnect,
  signIn: startSignOut,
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
