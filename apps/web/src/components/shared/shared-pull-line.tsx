import { LogoMark } from "@avazal/ui/components/brand/logo-mark";
import { MARK_VIEWBOX } from "@avazal/ui/lib/theme/brand";
import { cn } from "@avazal/ui/lib/utils";
import { requestAccessHref } from "@/components/shared/shared-links";
import { FADE_LINK } from "@/lib/links/link-classes";

export function SharedPullLine({
  className,
  id,
}: {
  readonly className?: string;
  readonly id: string;
}) {
  return (
    <div
      className={cn(
        "flex h-12 shrink-0 items-center justify-center gap-2 border-border border-t text-xs leading-4",
        className
      )}
      data-design="shared-pull-line"
    >
      <svg
        aria-hidden="true"
        className="size-4 text-ink"
        fill="currentColor"
        viewBox={MARK_VIEWBOX}
      >
        <LogoMark />
      </svg>
      <span className="text-ink-faint">Made with Avazal</span>
      <span aria-hidden className="text-ink-subtle">
        ·
      </span>
      <a
        className={cn(FADE_LINK, "font-medium text-ink-body")}
        href={requestAccessHref(id)}
      >
        Request access
      </a>
    </div>
  );
}
