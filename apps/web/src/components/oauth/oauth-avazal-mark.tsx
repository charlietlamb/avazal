import { LogoMark } from "@avazal/ui/components/brand/logo-mark";
import { MARK_VIEWBOX } from "@avazal/ui/lib/theme/brand";

export function OAuthAvazalMark() {
  return (
    <span className="flex size-12 items-center justify-center rounded-panel bg-raised text-ink shadow-hairline">
      <svg
        aria-hidden="true"
        className="size-6"
        fill="currentColor"
        viewBox={MARK_VIEWBOX}
      >
        <LogoMark />
      </svg>
    </span>
  );
}
