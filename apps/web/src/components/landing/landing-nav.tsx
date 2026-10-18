import { Wordmark } from "@avazal/ui/components/wordmark";
import { cn } from "@avazal/ui/lib/utils";
import { Link } from "@tanstack/react-router";
import { GoogleSignInButton } from "@/components/auth/google-sign-in-button";
import { FADE_LINK, PRIMARY_CTA } from "@/lib/link-classes";
import { CONTACT_URL, DOCS_URL } from "@/lib/urls";

const QUIET =
  "hidden text-[14px] text-muted-foreground transition-colors duration-150 hover:text-foreground sm:inline";

export function LandingNav({ signIn = true }: { readonly signIn?: boolean }) {
  return (
    <header className="absolute inset-x-0 top-0 flex h-16 items-center justify-between px-6 lg:px-[72px]">
      <Link aria-label="Avazal home" className={FADE_LINK} to="/">
        <Wordmark />
      </Link>
      <nav className="flex items-center gap-5">
        <a className={QUIET} href={DOCS_URL} rel="noreferrer" target="_blank">
          Docs
        </a>
        {signIn ? (
          <>
            <GoogleSignInButton className={cn(FADE_LINK, "text-[14px]")} />
            <a className={cn(PRIMARY_CTA, "h-[30px] px-3")} href={CONTACT_URL}>
              Talk to us
            </a>
          </>
        ) : null}
      </nav>
    </header>
  );
}
