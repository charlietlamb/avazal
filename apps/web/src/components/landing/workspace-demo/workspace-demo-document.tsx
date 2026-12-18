import { HeaderBar } from "@avazal/ui/components/header-bar/header-bar";
import { marked } from "marked";
import { FileOutlineIcon } from "@/components/chat/surfaces/surface-icons";
import { CanvasProse } from "@/components/chat/tabs/canvas/canvas-prose";
import { CanvasTitle } from "@/components/chat/tabs/canvas/canvas-title";

const TITLE = "Field guide";
const RIDGE_PHOTO = "/landing/shared/landscape.jpg";
const imageSource = (src: string) => (src === RIDGE_PHOTO ? src : null);
const HTML = marked.parse(
  [
    "We’ll use the **ridge photo** for the opening spread.",
    "",
    "- [x] Choose the cover photo",
    "- [x] Check the mobile crop",
    "- [ ] Review the final copy",
    "",
    "```ts",
    "const cover = {",
    '  image: "ridge.jpg",',
    '  layout: "wide",',
    "} as const;",
    "```",
    "",
    `![Mountain ridge](${RIDGE_PHOTO})`,
  ].join("\n"),
  { async: false }
);

export function WorkspaceDemoDocument() {
  return (
    <>
      <HeaderBar className="border-border-subtle" size="pane">
        <FileOutlineIcon aria-hidden className="shrink-0 text-icon" />
        <HeaderBar.Title>Canvas</HeaderBar.Title>
      </HeaderBar>
      <div className="@container min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-6">
        <div className="mx-auto flex max-w-150 flex-col @sm:gap-5 gap-3 @sm:py-3">
          <CanvasTitle>{TITLE}</CanvasTitle>
          <div className="@max-sm:[&>div]:gap-2 [&_img]:w-full [&_img]:object-cover @sm:[&_p:has(>img)]:block [&_p:has(>img)]:hidden [&_p>img]:h-36 [&_pre]:[--color-border:var(--border)] [&_pre]:[--color-code-keyword:var(--code-keyword)] [&_pre]:[--color-code-plain:var(--code-plain)] [&_pre]:[--color-code-string:var(--code-string)] [&_pre]:[--color-raised:var(--raised)]">
            <CanvasProse html={HTML} imageSource={imageSource} title={TITLE} />
          </div>
        </div>
      </div>
    </>
  );
}
