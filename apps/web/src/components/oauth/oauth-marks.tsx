import { LogoMark } from "@avazal/ui/components/brand/logo-mark";
import { initials } from "@avazal/ui/lib/text/initials";
import { MARK_VIEWBOX } from "@avazal/ui/lib/theme/brand";
import { ArrowsLeftRightIcon } from "@phosphor-icons/react";
import type { OAuthApp } from "@/oauth/oauth-api";
import { appName } from "@/oauth/oauth-request";

const TILE =
  "flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-[10px] bg-panel shadow-hairline";

export function OAuthMarks({ app }: { readonly app: OAuthApp | undefined }) {
  const name = appName(app);
  return (
    <div className="flex items-center gap-3">
      <span className={TILE}>
        {app?.logo_uri ? (
          <img
            alt=""
            className="size-full object-cover"
            height={40}
            referrerPolicy="no-referrer"
            src={app.logo_uri}
            width={40}
          />
        ) : (
          <span className="font-semibold text-ink-muted text-sm">
            {initials(name, name, 1)}
          </span>
        )}
      </span>
      <ArrowsLeftRightIcon className="size-3.5 text-ink-faint" />
      <span className={TILE}>
        <svg
          aria-hidden="true"
          className="size-5 text-ink"
          fill="currentColor"
          viewBox={MARK_VIEWBOX}
        >
          <LogoMark />
        </svg>
      </span>
    </div>
  );
}
