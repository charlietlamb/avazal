import { buttonVariants } from "@avazal/ui/lib/button-variants";
import { cn } from "@avazal/ui/lib/utils";
import { AuthFrame } from "@/components/auth/auth-frame";
import { GoogleSignInButton } from "@/components/auth/google-sign-in-button";
import { UseTestOrgButton } from "@/components/auth/use-test-org-button";
import { useSignInResult } from "@/lib/use-sign-in-result";

export function DesktopSignIn() {
  useSignInResult();
  return (
    <AuthFrame
      body="Use the Google account your team works in."
      title="Sign in to Avazal"
    >
      <GoogleSignInButton
        className={cn(
          buttonVariants({ variant: "brand", size: "lg" }),
          "justify-center"
        )}
      />
      {import.meta.env.DEV ? <UseTestOrgButton /> : null}
    </AuthFrame>
  );
}
