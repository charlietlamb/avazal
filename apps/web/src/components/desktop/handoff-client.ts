import type { SignInFlow } from "@avazal/schema/desktop/desktop";
import { electronProxyClient } from "@better-auth/electron/proxy";
import { createAuthClient } from "better-auth/react";
import { toAppError } from "@/errors/app-error";
import { toastAppError } from "@/errors/show-error-toast";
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

export const openApp = () => handoffClient.ensureElectronRedirect();

export const reportErrors = (task: () => Promise<unknown>) => () => {
  task().catch((error: unknown) => toastAppError(toAppError(error)));
};
