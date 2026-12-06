import { Fragment } from "react";

const LINKS = ["first", "second", "third"] as const;

export function ChainsEmptyArt() {
  return (
    <div aria-hidden className="flex items-center gap-1.5">
      {LINKS.map((link, index) => (
        <Fragment key={link}>
          {index > 0 && <div className="h-px w-3 bg-line-strong" />}
          <div className="flex size-7 items-center justify-center rounded-lg shadow-[inset_0_0_0_1px_var(--color-border)]">
            {index === 0 && (
              <div className="size-1.5 rounded-[3px] shadow-[inset_0_0_0_1px_var(--color-ink-subtle)]" />
            )}
          </div>
        </Fragment>
      ))}
    </div>
  );
}
