import {
  DESKTOP_RETURN_PATH,
  DESKTOP_SCHEME,
  desktopOpenUrl,
} from "@avazal/schema/desktop-bridge";
import { Wordmark } from "@avazal/ui/components/wordmark";
import { buttonVariants } from "@avazal/ui/lib/button-variants";
import { electronProxyClient } from "@better-auth/electron/proxy";
import { createAuthClient } from "better-auth/react";
import { type ReactNode, useEffect, useState } from "react";
import { GoogleSignInButton } from "@/components/auth/google-sign-in-button";
import { toAppError } from "@/errors/app-error";
import { toastAppError } from "@/errors/show-error-toast";
import { unwrap } from "@/lib/auth-client";

export interface DesktopHandoff {
  readonly client_id: string;
  readonly code_challenge: string;
  readonly code_challenge_method: string;
  readonly flow?: "signIn" | "addAccount";
  readonly state: string;
}

function HandoffFrame({
  title,
  body,
  children,
}: {
  readonly title: string;
  readonly body: string;
  readonly children?: ReactNode;
}) {
  return (
    <main className="flex min-h-svh flex-col items-center justify-center gap-6 bg-background px-6 text-center text-foreground">
      <Wordmark />
      <div className="flex max-w-100 flex-col gap-2">
        <h1 className="font-display font-medium text-display-sm tracking-display-sm">
          {title}
        </h1>
        <p className="text-base text-muted-foreground">{body}</p>
      </div>
      {children}
    </main>
  );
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

  if (opening) {
    return (
      <HandoffFrame
        body="You can close this tab once Avazal opens."
        title="Opening Avazal"
      />
    );
  }
  return (
    <HandoffFrame
      body="Sign in to continue in the Avazal app for Mac."
      title="Sign in to Avazal"
    >
      <div className="flex flex-col items-center gap-2.5">
        {user ? (
          <button
            className={buttonVariants({ variant: "brand", size: "lg" })}
            onClick={reportErrors(continueAs)}
            type="button"
          >
            Continue as {user.email}
          </button>
        ) : null}
        <GoogleSignInButton
          className={buttonVariants({
            variant: user ? "outline" : "brand",
            size: "lg",
          })}
          onClick={reportErrors(signInWithGoogle)}
        />
      </div>
    </HandoffFrame>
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
    if (error) {
      return;
    }
    if (next) {
      window.location.replace(target);
    } else {
      openApp();
    }
  }, [error, next, target]);
  return (
    <HandoffFrame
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
    </HandoffFrame>
  );
}
