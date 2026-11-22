import {
  DESKTOP_CONNECT_PATH,
  DESKTOP_RETURN_PATH,
} from "@avazal/schema/desktop/bridge";
import { buttonVariants } from "@avazal/ui/lib/styles/buttons/button-variants";
import { useEffect, useState } from "react";
import { GoogleSignInButton } from "@/components/auth/google-sign-in-button";
import { DesktopReturn } from "@/components/desktop/desktop-return";
import {
  type DesktopHandoff,
  handoffClient,
  openApp,
  reportErrors,
} from "@/components/desktop/handoff-client";
import { LandingFrame } from "@/components/landing/landing-frame";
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
    <LandingFrame
      body={
        redirecting
          ? "Taking you to Google to sign in."
          : "Sign in to continue in the Avazal app for Mac."
      }
      title="Sign in to Avazal."
    >
      <div className="flex flex-wrap items-center gap-3">
        {user ? (
          <button
            className={buttonVariants({ size: "xl" })}
            onClick={reportErrors(continueAs)}
            type="button"
          >
            Continue as {user.email}
          </button>
        ) : null}
        <GoogleSignInButton
          className={buttonVariants({
            variant: user ? "glass" : "default",
            size: "xl",
          })}
          onClick={reportErrors(signInWithGoogle)}
        />
      </div>
    </LandingFrame>
  );
}
