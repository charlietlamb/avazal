import { LogoMark } from "@avazal/ui/components/brand/logo-mark";
import {
  AVATAR_TONE,
  avatarToneFor,
} from "@avazal/ui/lib/styles/avatar-styles";
import { initials } from "@avazal/ui/lib/text/initials";
import { MARK_VIEWBOX } from "@avazal/ui/lib/theme/brand";
import { cn } from "@avazal/ui/lib/utils";
import type { OAuthApp } from "@/oauth/oauth-api";
import { appName } from "@/oauth/oauth-request";

export function OAuthMarks({ app }: { readonly app: OAuthApp | undefined }) {
  const name = appName(app);
  return (
    <div className="relative size-13 shrink-0">
      <span
        className={cn(
          "flex size-12 items-center justify-center overflow-hidden rounded-panel font-semibold text-page",
          AVATAR_TONE[avatarToneFor(name)]
        )}
      >
        {app?.logo_uri ? (
          <img
            alt=""
            className="size-full object-cover"
            height={48}
            referrerPolicy="no-referrer"
            src={app.logo_uri}
            width={48}
          />
        ) : (
          initials(name, name).slice(0, 1)
        )}
      </span>
      <span className="absolute top-7.5 left-7.5 flex size-6 items-center justify-center rounded-sm bg-raised text-ink shadow-hairline ring-2 ring-panel">
        <svg
          aria-hidden="true"
          className="size-3.5"
          fill="currentColor"
          viewBox={MARK_VIEWBOX}
        >
          <LogoMark />
        </svg>
      </span>
    </div>
  );
}
