import { LogoMark } from "@avazal/ui/components/brand/logo-mark";
import { MARK_VIEWBOX } from "@avazal/ui/lib/theme/brand";
import { cn } from "@avazal/ui/lib/utils";
import { Link } from "@tanstack/react-router";
import { FADE_LINK } from "@/lib/links/link-classes";

export function LandingMark({ className }: { readonly className?: string }) {
  return (
    <Link aria-label="Avazal home" className={FADE_LINK} reloadDocument to="/">
      <svg
        aria-hidden="true"
        className={cn("size-7.5", className)}
        fill="currentColor"
        viewBox={MARK_VIEWBOX}
      >
        <LogoMark />
      </svg>
    </Link>
  );
}
