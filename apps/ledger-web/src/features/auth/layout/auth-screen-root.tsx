import type { ReactNode } from "react";
import { LegalLinks } from "@/features/auth/layout/legal-links";

export function AuthScreenRoot({
  children,
  footer,
}: {
  readonly children: ReactNode;
  readonly footer?: ReactNode;
}) {
  return (
    <div className="flex h-full flex-col items-center bg-background px-6 text-xs/4">
      <main className="flex grow basis-0 items-center justify-center pb-10">
        <div className="flex w-95 shrink-0 flex-col items-start gap-7">
          {children}
        </div>
      </main>
      <footer className="flex flex-col items-center gap-2.5 pb-6">
        {footer}
        <LegalLinks />
      </footer>
    </div>
  );
}
