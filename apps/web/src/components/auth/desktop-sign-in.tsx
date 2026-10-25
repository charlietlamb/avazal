import { Logo } from "@avazal/ui/components/logo";
import { Dither } from "@avazal/ui/components/ui/dither";
import { buttonVariants } from "@avazal/ui/lib/button-variants";
import { LANDING_DITHER } from "@avazal/ui/lib/dither-presets";
import { cn } from "@avazal/ui/lib/utils";
import { Link } from "@tanstack/react-router";
import { GoogleSignInButton } from "@/components/auth/google-sign-in-button";
import { UseTestOrgButton } from "@/components/auth/use-test-org-button";
import { FADE_LINK } from "@/lib/link-classes";
import { useSignInResult } from "@/lib/use-sign-in-result";

export function DesktopSignIn() {
  useSignInResult();
  return (
    <main className="relative isolate flex h-svh flex-col items-center overflow-hidden bg-background px-6 text-foreground">
      <Dither className="h-full" preset={LANDING_DITHER} />
      <div aria-hidden className="titlebar absolute inset-x-0 top-0 h-10" />
      <section className="flex flex-1 flex-col items-center justify-center gap-6 pb-10">
        <Logo className="size-10 text-ink" />
        <div className="flex flex-col items-center gap-1.5 text-center">
          <h1 className="font-display font-medium text-ink text-page">
            Sign in to Avazal
          </h1>
          <p className="text-label text-muted-foreground">
            Use the Google account your team works in.
          </p>
        </div>
        <GoogleSignInButton
          className={cn(
            buttonVariants({ variant: "brand", size: "lg" }),
            "justify-center"
          )}
        />
        {import.meta.env.DEV ? <UseTestOrgButton /> : null}
      </section>
      <nav className="flex items-center gap-5 pb-6">
        <Link
          className={cn(FADE_LINK, "text-label text-muted-foreground")}
          to="/privacy"
        >
          Privacy
        </Link>
        <Link
          className={cn(FADE_LINK, "text-label text-muted-foreground")}
          to="/terms"
        >
          Terms
        </Link>
      </nav>
    </main>
  );
}
