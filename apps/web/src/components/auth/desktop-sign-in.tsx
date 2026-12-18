import { cn } from "@avazal/ui/lib/utils";
import { useCallback, useEffect, useState } from "react";
import { GoogleSignInButton } from "@/components/auth/google-sign-in-button";
import { UseTestOrgButton } from "@/components/auth/test-org-button";
import { LandingFrame } from "@/components/landing/landing-frame";
import { signInToast } from "@/errors/connect-copy";
import { attempt, presentToast } from "@/errors/show-error-toast";
import { signInWithGoogle } from "@/lib/auth/auth-session-actions";
import { useSignInResult } from "@/lib/auth/use-sign-in-result";
import { desktop } from "@/lib/desktop/desktop";

const DESKTOP_SIGN_IN_FAILED = "desktop_sign_in_failed";

export function DesktopSignIn() {
  useSignInResult();
  const [waiting, setWaiting] = useState(false);
  const signIn = useCallback(
    attempt(async () => {
      setWaiting(true);
      try {
        await signInWithGoogle();
      } catch (error) {
        setWaiting(false);
        throw error;
      }
    }),
    []
  );
  useEffect(() => {
    if (desktop === null) {
      return;
    }
    const unsubscribe = desktop.on("signInFailed", () => {
      setWaiting(false);
      presentToast(signInToast(DESKTOP_SIGN_IN_FAILED), signIn);
    });
    return () => unsubscribe();
  }, [signIn]);
  return (
    <LandingFrame
      body="Use the Google account your team works in."
      title="Sign in to Avazal."
    >
      <div className="flex flex-col items-start gap-3">
        <GoogleSignInButton onClick={signIn} size="xl" variant="default" />
        <p
          aria-live="polite"
          className={cn(
            "h-5 text-label text-muted-foreground",
            !waiting && "invisible"
          )}
        >
          Finish signing in in your browser, then come back here.
        </p>
      </div>
      {import.meta.env.DEV ? <UseTestOrgButton /> : null}
    </LandingFrame>
  );
}
