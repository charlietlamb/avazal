import { Children, isValidElement, type ReactNode } from "react";

export function KeyAlternatives({
  children,
}: {
  readonly children: ReactNode;
}) {
  return (
    <span className="flex shrink-0 items-center gap-1.5">
      {Children.toArray(children).flatMap((child, index): ReactNode[] =>
        index > 0 && isValidElement(child)
          ? [
              <span
                aria-hidden
                className="text-2xs text-ink-subtle leading-3"
                key={`or${child.key}`}
              >
                or
              </span>,
              child,
            ]
          : [child]
      )}
    </span>
  );
}
