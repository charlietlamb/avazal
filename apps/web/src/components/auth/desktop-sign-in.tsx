import { buttonVariants } from "@avazal/ui/lib/styles/buttons/button-variants";
import { cn } from "@avazal/ui/lib/utils";
import { useEffect, useState } from "react";
import { AuthFrame } from "@/components/auth/auth-frame";
import { GoogleSignInButton } from "@/components/auth/google-sign-in-button";
import { UseTestOrgButton } from "@/components/auth/test-org-button";
import { signInToast } from "@/errors/connect-copy";
import { presentToast, startGoogleSignIn } from "@/errors/show-error-toast";
import { useSignInResult } from "@/lib/auth/use-sign-in-result";
import { desktop } from "@/lib/desktop/desktop";

const DESKTOP_SIGN_IN_FAILED = "desktop_sign_in_failed";

export function DesktopSignIn() {
  useSignInResult();
  const [waiting, setWaiting] = useState(false);
  useEffect(
    () =>
      desktop?.on("signInFailed", () => {
        setWaiting(false);
        presentToast(signInToast(DESKTOP_SIGN_IN_FAILED), startGoogleSignIn);
      }),
    []
  );
  return (
    <AuthFrame
      body="Use the Google account your team works in."
      title="Sign in to Avazal"
    >
      <div className="flex flex-col items-center gap-2.5">
        <GoogleSignInButton
          className={cn(
            buttonVariants({ variant: "brand", size: "lg" }),
            "justify-center"
          )}
          onClick={() => {
            setWaiting(true);
            startGoogleSignIn();
          }}
        />
        <p
          aria-live="polite"
          className={cn("h-4 text-ink-faint text-xs", !waiting && "invisible")}
        >
          Finish signing in in your browser, then come back here.
        </p>
      </div>
      {import.meta.env.DEV ? <UseTestOrgButton /> : null}
    </AuthFrame>
  );
}
