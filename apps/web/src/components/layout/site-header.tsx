import { Wordmark } from "@avazal/ui/components/brand/wordmark";
import { Link } from "@tanstack/react-router";
import { ThemeToggle } from "@/components/layout/theme-toggle";

export function SiteHeader() {
  return (
    <header className="relative z-10 flex h-16 items-center justify-between px-6 lg:px-18">
      <Link aria-label="Avazal home" to="/">
        <Wordmark />
      </Link>
      <ThemeToggle />
    </header>
  );
}
