import type { ChatProviderId } from "@avazal/schema/chat/ids";
import type { Capability } from "@avazal/schema/providers/capability";
import { showFailureToast } from "@avazal/ui/components/toast/show-failure-toast";
import { connectChat } from "@/chat/connect/connect-chat";
import { type AppError, toAppError } from "@/errors/app-error";
import { makeConnectivityToast } from "@/errors/connectivity-toast";
import {
  ACTION_LABELS,
  type ErrorAction,
  type ErrorToast,
  errorToast,
} from "@/errors/error-copy";
import { isUnreachable } from "@/errors/error-policy";
import { connectGmail } from "@/lib/auth/auth-linking";
import {
  addAccount,
  signInWithGoogle,
  signOut,
  signOutAll,
  switchAccount,
  switchWorkspace,
} from "@/lib/auth/auth-session-actions";
import { connectivity } from "@/lib/network/connectivity";
import { updatePermissions } from "@/settings/members/update-permissions";

export const attempt = (task: () => Promise<unknown>) => {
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

const TOAST_ACTION_LABELS: Record<ErrorAction, string> = {
  ...ACTION_LABELS,
  retry: "Retry",
};

export const presentToast = (shown: ErrorToast, retry?: () => void) => {
  if (shown.details) {
    console.error(`${shown.title} (${shown.details})`);
  }
  const run = errorActionRun(shown.action, retry);
  showFailureToast({
    id: shown.id,
    title: shown.title,
    detail: shown.description ?? undefined,
    action:
      run && shown.action
        ? { label: TOAST_ACTION_LABELS[shown.action], run }
        : undefined,
  });
};

const connectivityToast = makeConnectivityToast(connectivity);

export const toastAppError = (error: AppError, retry?: () => void) =>
  isUnreachable(error)
    ? connectivityToast.actionFailed(errorToast(error), retry)
    : presentToast(errorToast(error), retry);
