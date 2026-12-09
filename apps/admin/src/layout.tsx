import { Logo } from "@avazal/ui/components/brand/logo";
import { Button } from "@avazal/ui/components/buttons/button";
import type { ReactNode } from "react";

const theme = `const scheme=matchMedia("(prefers-color-scheme: dark)");const apply=()=>document.documentElement.classList.toggle("dark",scheme.matches);apply();scheme.addEventListener("change",apply);`;

export function Layout({
  children,
  nonce,
  title,
}: {
  readonly children: ReactNode;
  readonly nonce: string;
  readonly title: string;
}) {
  return (
    <html lang="en">
      <head>
        <meta charSet="utf-8" />
        <meta content="width=device-width, initial-scale=1" name="viewport" />
        <title>{`${title} · Avazal Admin`}</title>
        <script nonce={nonce}>{theme}</script>
        <link href="/staff/style.css" rel="stylesheet" />
      </head>
      <body className="min-h-screen bg-background font-sans text-ink text-label">
        <header className="border-border border-b bg-panel">
          <div className="mx-auto flex h-14 max-w-300 items-center justify-between px-4 sm:px-8">
            <div className="flex items-center gap-2.5">
              <Logo aria-hidden className="size-5" />
              <span className="font-semibold">Avazal</span>
              <span className="border-border border-l pl-2.5 text-ink-muted">
                Admin
              </span>
            </div>
            <form action="/staff/sign-out" method="post">
              <Button type="submit" variant="line">
                Sign out
              </Button>
            </form>
          </div>
        </header>
        <main className="mx-auto max-w-300 px-4 py-8 sm:px-8 sm:py-12">
          {children}
        </main>
      </body>
    </html>
  );
}
