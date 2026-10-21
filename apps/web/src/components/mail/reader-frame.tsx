import type { ReactNode } from "react";

export function ReaderFrame({
  aside,
  children,
  footer,
}: {
  readonly aside?: ReactNode;
  readonly children: ReactNode;
  readonly footer: ReactNode;
}) {
  return (
    <>
      <div className="flex min-h-0 flex-1">
        <article className="group/article flex min-h-0 min-w-0 flex-1 justify-center overflow-y-auto pt-3 pr-10 pb-8 pl-2 [overflow-anchor:none] [scrollbar-gutter:stable_both-edges]">
          <div className="flex w-full min-w-0 max-w-[600px] flex-col">
            {children}
          </div>
        </article>
        {aside}
      </div>
      {footer}
    </>
  );
}
