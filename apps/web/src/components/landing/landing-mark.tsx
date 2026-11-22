import { LogoMark } from "@avazal/ui/components/brand/logo-mark";
import { MARK_VIEWBOX } from "@avazal/ui/lib/theme/brand";
import { Link } from "@tanstack/react-router";
import { FADE_LINK } from "@/lib/links/link-classes";

export function LandingMark() {
  return (
    <Link aria-label="Avazal home" className={FADE_LINK} to="/">
      <svg
        aria-hidden="true"
        className="size-7.5"
        fill="currentColor"
        viewBox={MARK_VIEWBOX}
      >
        <LogoMark />
      </svg>
    </Link>
  );
}
