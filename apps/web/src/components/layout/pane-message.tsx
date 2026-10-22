import type { ReactNode } from "react";

export function PaneMessage({
  description,
  heading: Heading = "h2",
  title,
}: {
  readonly description: ReactNode;
  readonly heading?: "h1" | "h2";
  readonly title: string;
}) {
  return (
    <div className="flex w-100 max-w-full flex-col items-center gap-1.5 text-center">
      <Heading
        className="text-balance font-medium text-ink text-title leading-5"
        key={title}
      >
        {title}
      </Heading>
      {description ? (
        <p className="whitespace-pre-line text-pretty text-ink-faint text-label leading-4.5">
          {description}
        </p>
      ) : null}
    </div>
  );
}
