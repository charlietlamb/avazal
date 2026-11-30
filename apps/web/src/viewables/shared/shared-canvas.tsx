import { CanvasProse } from "@/components/chat/tabs/canvas/canvas-prose";
import { CanvasTitle } from "@/components/chat/tabs/canvas/canvas-title";

export function SharedCanvas({
  html,
  title,
}: {
  readonly html: string;
  readonly title: string;
}) {
  return (
    <div className="flex min-h-0 flex-1 flex-col items-center overflow-y-auto px-6 py-10 [scrollbar-gutter:stable]">
      <div className="flex w-170 max-w-full flex-col gap-5">
        <CanvasTitle>{title}</CanvasTitle>
        <CanvasProse html={html} title={title} />
      </div>
    </div>
  );
}
