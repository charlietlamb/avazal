import { scopesFor } from "@avazal/schema/deliverability";
import type { SignInFlow } from "@avazal/schema/desktop";
import { DESKTOP_RETURN_PATH } from "@avazal/schema/desktop-bridge";
import { electronProxyClient } from "@better-auth/electron/proxy";
import { createAuthClient } from "better-auth/react";
import { toAppError } from "@/errors/app-error";
import { toastAppError } from "@/errors/show-error-toast";
import { unwrap } from "@/lib/auth-client";
import { desktopScheme } from "@/lib/desktop-scheme";

export interface DesktopHandoff {
  readonly client_id: string;
  readonly code_challenge: string;
  readonly code_challenge_method: string;
  readonly flow?: SignInFlow;
  readonly state: string;
}

export const handoffClient = createAuthClient({
  plugins: [
    electronProxyClient({
      protocol: { scheme: desktopScheme },
      cookiePrefix: "avazal",
    }),
  ],
});

export const openApp = () => handoffClient.ensureElectronRedirect();

const GMAIL_PROVIDER_ID = "gmail";
const EVERY_CAPABILITY = scopesFor(["mail", "calendar", "contacts"]);

export const connectGoogle = async () => {
  const accounts = await unwrap(handoffClient.listAccounts());
  if (accounts.some((account) => account.providerId === GMAIL_PROVIDER_ID)) {
    openApp();
    return;
  }
  const { url } = await unwrap(
    handoffClient.$fetch<{ url: string }>("/oauth2/link", {
      method: "POST",
      body: {
        providerId: GMAIL_PROVIDER_ID,
        scopes: [...EVERY_CAPABILITY],
        callbackURL: DESKTOP_RETURN_PATH,
        errorCallbackURL: DESKTOP_RETURN_PATH,
      },
    })
  );
  window.location.assign(url);
};

export const reportErrors = (task: () => Promise<unknown>) => () => {
  task().catch((error: unknown) => toastAppError(toAppError(error)));
};
