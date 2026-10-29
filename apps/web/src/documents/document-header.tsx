import type { FileNode } from "@avazal/schema/documents";
import { Button } from "@avazal/ui/components/button";
import { CopyButton } from "@avazal/ui/components/copy-button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@avazal/ui/components/dropdown-menu";
import { DotsThreeIcon, ExportIcon } from "@phosphor-icons/react";
import type { ReactNode } from "react";
import { DocumentBreadcrumb } from "@/documents/document-breadcrumb";
import { HEADER_ICON_BUTTON } from "@/documents/document-header-actions";
import { DocumentModeSwitch } from "@/documents/document-mode-switch";
import type { DocumentMode } from "@/documents/document-view";

const downloadMarkdown = (name: string, markdown: string) => {
  const url = URL.createObjectURL(
    new Blob([markdown], { type: "text/markdown" })
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = name.endsWith(".md") ? name : `${name}.md`;
  link.click();
  URL.revokeObjectURL(url);
};

export function DocumentHeader({
  children,
  markdown,
  mode,
  onHistory,
  onMode,
  onProperties,
  status,
  trail,
}: {
  readonly children?: ReactNode;
  readonly markdown: string;
  readonly mode: DocumentMode;
  readonly onHistory: () => void;
  readonly onMode: (mode: DocumentMode) => void;
  readonly onProperties: () => void;
  readonly status: ReactNode;
  readonly trail: readonly Pick<FileNode, "id" | "name">[];
}) {
  const name = trail.at(-1)?.name ?? "document";
  return (
    <header className="flex h-11 shrink-0 items-center justify-between gap-2 border-border-subtle border-b pr-3 pl-4.5">
      <DocumentBreadcrumb trail={trail} />
      <div className="flex min-w-0 items-center gap-1">
        {status}
        <DocumentModeSwitch mode={mode} onMode={onMode} />
        <CopyButton
          className={HEADER_ICON_BUTTON}
          label="Copy Markdown"
          value={markdown}
        />
        <Button
          aria-label="Export Markdown"
          className={HEADER_ICON_BUTTON}
          onClick={() => downloadMarkdown(name, markdown)}
          size="icon-sm"
          variant="bare"
        >
          <ExportIcon aria-hidden="true" />
        </Button>
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                aria-label="More actions"
                className={HEADER_ICON_BUTTON}
                size="icon-sm"
                variant="bare"
              />
            }
          >
            <DotsThreeIcon aria-hidden="true" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onClick={onHistory}>
              Version history
            </DropdownMenuItem>
            <DropdownMenuItem onClick={onProperties}>
              Properties
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        {children}
      </div>
    </header>
  );
}
