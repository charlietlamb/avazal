import { Wordmark } from "@avazal/ui/components/wordmark";
import { cn } from "@avazal/ui/lib/utils";
import { Link } from "@tanstack/react-router";
import { GoogleSignInButton } from "@/components/auth/google-sign-in-button";
import { BRAND_CTA, FADE_LINK } from "@/lib/link-classes";

export function LandingNav() {
  return (
    <header className="absolute inset-x-0 top-0 px-6">
      <div className="mx-auto flex h-[68px] max-w-[1120px] items-center justify-between">
        <Link aria-label="Avazal home" className={FADE_LINK} to="/">
          <Wordmark />
        </Link>
        <GoogleSignInButton className={cn(BRAND_CTA, "h-[34px] px-3.5")} />
      </div>
    </header>
  );
}
