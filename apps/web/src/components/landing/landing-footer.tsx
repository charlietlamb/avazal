import { Link } from "@tanstack/react-router";
import { LegalLinks } from "@/components/auth/legal-links";
import { FADE_LINK } from "@/lib/links/link-classes";

export function LandingFooter() {
  return (
    <footer className="flex flex-wrap items-center justify-between gap-x-5 gap-y-3 py-8 text-label text-muted-foreground">
      <span>© {new Date().getFullYear()} Avazal</span>
      <div className="flex flex-wrap items-center gap-5">
        <Link className={FADE_LINK} to="/about">
          About
        </Link>
        <Link className={FADE_LINK} to="/contact">
          Contact
        </Link>
        <LegalLinks />
      </div>
    </footer>
  );
}
