import { DESKTOP_RETURN_PATH } from "@avazal/schema/desktop/bridge";
import type { SignInFlow } from "@avazal/schema/desktop/desktop";
import { electronProxyClient } from "@better-auth/electron/proxy";
import { createAuthClient } from "better-auth/react";
import { Schema } from "effect";
import { toAppError } from "@/errors/app-error";
import { toastAppError } from "@/errors/show-error-toast";
import {
  GMAIL_PROVIDER_ID,
  GOOGLE_CAPABILITIES,
} from "@/lib/auth/auth-linking";
import { unwrap } from "@/lib/auth/auth-result";
import { desktopScheme } from "@/lib/desktop/desktop-scheme";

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

const LinkRedirect = Schema.Struct({ url: Schema.String });
const decodeLinkRedirect = Schema.decodeUnknownPromise(LinkRedirect);

export const openApp = () => handoffClient.ensureElectronRedirect();

export const connectGoogle = async () => {
  const accounts = await unwrap(handoffClient.listAccounts());
  if (accounts.some((account) => account.providerId === GMAIL_PROVIDER_ID)) {
    openApp();
    return;
  }
  const { url } = await decodeLinkRedirect(
    await unwrap(
      handoffClient.$fetch<unknown>("/oauth2/link", {
        method: "POST",
        body: {
          providerId: GMAIL_PROVIDER_ID,
          scopes: [...GOOGLE_CAPABILITIES],
          callbackURL: DESKTOP_RETURN_PATH,
          errorCallbackURL: DESKTOP_RETURN_PATH,
        },
      })
    )
  );
  window.location.assign(url);
};

export const reportErrors = (task: () => Promise<unknown>) => () => {
  task().catch((error: unknown) => toastAppError(toAppError(error)));
};
