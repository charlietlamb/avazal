import { LogoMark } from "@avazal/ui/components/brand/logo-mark";
import { MARK_VIEWBOX } from "@avazal/ui/lib/theme/brand";
import { cn } from "@avazal/ui/lib/utils";
import { Link } from "@tanstack/react-router";

export function MadeWithAvazal({ className }: { readonly className?: string }) {
  return (
    <Link
      className={cn(
        "flex shrink-0 items-center gap-1.5 text-ink-faint text-label transition-colors hover:text-ink-muted",
        className
      )}
      data-made-with=""
      to="/"
    >
      <svg
        aria-hidden="true"
        className="size-3.5"
        fill="currentColor"
        viewBox={MARK_VIEWBOX}
      >
        <LogoMark />
      </svg>
      Made with Avazal
    </Link>
  );
}
