import { LogoMark } from "@avazal/ui/components/brand/logo-mark";
import { MARK_VIEWBOX } from "@avazal/ui/lib/theme/brand";
import { cn } from "@avazal/ui/lib/utils";
import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { LegalLinks } from "@/components/auth/legal-links";
import { FADE_LINK } from "@/lib/links/link-classes";

export function OAuthFrame({
  body,
  children,
  host,
  mark,
  title,
}: {
  readonly body?: string;
  readonly children?: ReactNode;
  readonly host?: string | null;
  readonly mark: ReactNode;
  readonly title: ReactNode;
}) {
  return (
    <main className="flex min-h-svh flex-col bg-panel px-5 sm:px-10">
      <header className="flex h-16 shrink-0 items-center">
        <Link
          className={cn(
            FADE_LINK,
            "flex items-center gap-2 font-semibold text-ink text-title"
          )}
          to="/"
        >
          <svg
            aria-hidden="true"
            className="size-4.5"
            fill="currentColor"
            viewBox={MARK_VIEWBOX}
          >
            <LogoMark />
          </svg>
          Avazal
        </Link>
      </header>
      <section className="flex flex-1 flex-col items-center justify-center py-8">
        <div className="flex w-full max-w-100 flex-col">
          <div className="flex flex-col items-center gap-5 text-center">
            {mark}
            <div className="flex flex-col items-center gap-1.5">
              <h1 className="wrap-anywhere font-semibold text-heading text-ink tracking-title">
                {title}
              </h1>
              {host ? (
                <p className="font-mono text-ink-secondary text-xs">{host}</p>
              ) : null}
              {body === undefined ? null : (
                <p className="wrap-anywhere text-ink-secondary text-message">
                  {body}
                </p>
              )}
            </div>
          </div>
          {children}
        </div>
      </section>
      <footer className="flex h-14 shrink-0 items-center justify-center sm:justify-end">
        <LegalLinks />
      </footer>
    </main>
  );
}
