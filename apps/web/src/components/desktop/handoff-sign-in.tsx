import {
  DESKTOP_CONNECT_PATH,
  DESKTOP_RETURN_PATH,
} from "@avazal/schema/desktop/bridge";
import { buttonVariants } from "@avazal/ui/lib/styles/buttons/button-variants";
import { cn } from "@avazal/ui/lib/utils";
import { useEffect, useState } from "react";
import { AuthFrame } from "@/components/auth/auth-frame";
import { GoogleSignInButton } from "@/components/auth/google-sign-in-button";
import { DesktopReturn } from "@/components/desktop/desktop-return";
import {
  type DesktopHandoff,
  handoffClient,
  openApp,
  reportErrors,
} from "@/components/desktop/handoff-client";
import { unwrap } from "@/lib/auth/auth-result";
import { runOncePerSession } from "@/lib/run-once";

export function HandoffSignIn({
  handoff,
}: {
  readonly handoff: DesktopHandoff;
}) {
  const session = handoffClient.useSession();
  const [opening, setOpening] = useState(false);
  const { flow, ...query } = handoff;
  const user = flow === "addAccount" ? null : session.data?.user;

  const signInWithGoogle = () =>
    unwrap(
      handoffClient.signIn.social({
        provider: "google",
        callbackURL: DESKTOP_CONNECT_PATH,
        errorCallbackURL: DESKTOP_RETURN_PATH,
        fetchOptions: { query },
      })
    );

  const continueAs = async () => {
    await handoffClient.$fetch("/electron/transfer-user", {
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
