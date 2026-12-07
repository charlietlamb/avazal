import type { ReactNode } from "react";
import { SharedCardShell } from "@/components/shared/shared-card-shell";

export const OAUTH_COLUMN = "flex w-full max-w-110 flex-col";

export function OAuthFrame({
  body,
  children,
  mark,
  title,
}: {
  readonly body?: string;
  readonly children?: ReactNode;
  readonly mark: ReactNode;
  readonly title: string;
}) {
  return (
    <SharedCardShell backdrop={null}>
      <div className={OAUTH_COLUMN}>
        <header className="flex flex-col items-center text-center">
          {mark}
          <h1 className="wrap-anywhere pt-6 font-semibold text-ink text-subject tracking-title">
            {title}
          </h1>
          {body === undefined ? null : (
            <p className="wrap-anywhere pt-2 text-ink-muted text-message">
              {body}
            </p>
          )}
        </header>
        {children}
      </div>
    </SharedCardShell>
  );
}
