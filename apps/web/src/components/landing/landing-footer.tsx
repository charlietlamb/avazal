import { Link } from "@tanstack/react-router";
import { LegalLinks } from "@/components/auth/legal-links";
import { LandingMark } from "@/components/landing/landing-mark";
import { ThemeSwitch } from "@/components/landing/theme-switch";
import { MUTED_LINK } from "@/lib/links/link-classes";

export function LandingFooter() {
  return (
    <footer className="mt-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-4 py-8 text-label">
      <div className="flex items-center gap-2.5 text-muted-foreground">
        <LandingMark className="size-4" />
        <span>© {new Date().getFullYear()} Avazal</span>
      </div>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
        <LegalLinks reloadDocument>
          <Link className={MUTED_LINK} reloadDocument to="/about">
            About
          </Link>
          <Link className={MUTED_LINK} reloadDocument to="/contact">
            Contact
          </Link>
        </LegalLinks>
        <span aria-hidden className="hidden h-4 w-px bg-border sm:block" />
        <ThemeSwitch />
      </div>
    </footer>
  );
}
