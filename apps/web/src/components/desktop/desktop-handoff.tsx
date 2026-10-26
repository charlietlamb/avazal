import {
  DESKTOP_RETURN_PATH,
  DESKTOP_SCHEME,
  desktopOpenUrl,
} from "@avazal/schema/desktop-bridge";
import { buttonVariants } from "@avazal/ui/lib/button-variants";
import { cn } from "@avazal/ui/lib/utils";
import { electronProxyClient } from "@better-auth/electron/proxy";
import { createAuthClient } from "better-auth/react";
import { useEffect, useState } from "react";
import { AuthFrame } from "@/components/auth/auth-frame";
import { GoogleSignInButton } from "@/components/auth/google-sign-in-button";
import { toAppError } from "@/errors/app-error";
import { toastAppError } from "@/errors/show-error-toast";
import { unwrap } from "@/lib/auth-client";
import { runOncePerSession } from "@/lib/run-once";

export interface DesktopHandoff {
  readonly client_id: string;
  readonly code_challenge: string;
  readonly code_challenge_method: string;
  readonly flow?: "signIn" | "addAccount";
  readonly state: string;
}

const authClient = createAuthClient({
  plugins: [
    electronProxyClient({
      protocol: { scheme: DESKTOP_SCHEME },
      cookiePrefix: "avazal",
    }),
  ],
});

const openApp = () => authClient.ensureElectronRedirect();

const reportErrors = (task: () => Promise<unknown>) => () => {
  task().catch((error: unknown) => toastAppError(toAppError(error)));
};

export function DesktopSignIn({
  handoff,
}: {
  readonly handoff: DesktopHandoff;
}) {
  const session = authClient.useSession();
  const [opening, setOpening] = useState(false);
  const { flow, ...query } = handoff;
  const user = flow === "addAccount" ? null : session.data?.user;

  const signInWithGoogle = () =>
    unwrap(
      authClient.signIn.social({
        provider: "google",
        callbackURL: DESKTOP_RETURN_PATH,
        errorCallbackURL: DESKTOP_RETURN_PATH,
        fetchOptions: { query },
      })
    );

  const continueAs = async () => {
    await authClient.$fetch("/electron/transfer-user", {
      method: "POST",
      query,
      body: {},
      throw: true,
    });
    setOpening(true);
    openApp();
  };

  const redirecting = !(session.isPending || user);
  useEffect(() => {
    if (redirecting) {
      runOncePerSession(
        `desktop-sign-in.${query.state}`,
        reportErrors(signInWithGoogle)
      );
    }
  });

  if (opening) {
    return <DesktopReturn next="/" />;
  }
  return (
    <AuthFrame
      body={
        redirecting
          ? "Taking you to Google to sign in."
          : "Sign in to continue in the Avazal app for Mac."
      }
      title="Sign in to Avazal"
    >
      <div className="flex flex-col items-center gap-2.5">
        {user ? (
          <button
            className={cn(
              buttonVariants({ variant: "brand", size: "lg" }),
              "justify-center"
            )}
            onClick={reportErrors(continueAs)}
            type="button"
          >
            Continue as {user.email}
          </button>
        ) : null}
        <GoogleSignInButton
          className={cn(
            buttonVariants({ variant: user ? "outline" : "brand", size: "lg" }),
            "justify-center"
          )}
          onClick={reportErrors(signInWithGoogle)}
        />
      </div>
    </AuthFrame>
  );
}

export function DesktopReturn({
  next,
  error,
}: {
  readonly next?: string;
  readonly error?: string;
}) {
  const target = desktopOpenUrl(next ?? "/");
  useEffect(() => {
    if (!(error || next)) {
      openApp();
    }
  }, [error, next]);
  return (
    <AuthFrame
      body={
        error
          ? "Something went wrong. Return to Avazal and try again."
          : "You can close this tab once Avazal opens."
      }
      title={error ? "Sign-in did not finish" : "Opening Avazal"}
    >
      <a
        className={buttonVariants({ variant: "outline", size: "lg" })}
        href={target}
      >
        Open Avazal
      </a>
    </AuthFrame>
  );
}
