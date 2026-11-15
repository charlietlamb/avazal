import { Logo } from "@avazal/ui/components/brand/logo";
import { Dither } from "@avazal/ui/components/ui/dither/dither";
import { LANDING_DITHER } from "@avazal/ui/lib/theme/dither-presets";
import type { ReactNode } from "react";
import { LegalLinks } from "@/components/auth/legal-links";

export function AuthFrame({
  title,
  body,
  children,
}: {
  readonly title: string;
  readonly body?: string;
  readonly children?: ReactNode;
}) {
  return (
    <main className="relative isolate flex h-svh flex-col items-center overflow-hidden bg-background px-6 text-foreground">
      <Dither className="h-full" preset={LANDING_DITHER} />
      <div aria-hidden className="titlebar absolute inset-x-0 top-0 h-10" />
      <section className="flex flex-1 flex-col items-center justify-center gap-6 pb-10">
        <Logo className="size-10 text-ink" />
        <div className="flex flex-col items-center gap-1.5 text-center">
          <h1 className="font-heading font-medium text-ink text-page">
            {title}
          </h1>
          {body === undefined ? null : (
            <p className="text-label text-muted-foreground">{body}</p>
          )}
        </div>
        {children}
      </section>
      <LegalLinks className="pb-6" />
    </main>
  );
}
