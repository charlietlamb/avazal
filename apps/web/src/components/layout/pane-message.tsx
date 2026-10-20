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
    <div className="flex w-[400px] max-w-full flex-col items-center gap-1.5 text-center">
      <Heading
        className="text-balance font-medium text-[15px] text-ink leading-5"
        key={title}
      >
        {title}
      </Heading>
      {description ? (
        <p className="whitespace-pre-line text-pretty text-[13px] text-ink-faint leading-[18px]">
          {description}
        </p>
      ) : null}
    </div>
  );
}
