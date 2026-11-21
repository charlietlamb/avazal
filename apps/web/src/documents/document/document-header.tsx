import { CopyButton } from "@avazal/ui/components/buttons/copy-button";
import { IconButton } from "@avazal/ui/components/buttons/icon-button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { cn } from "@avazal/ui/lib/utils";
import { DotsThreeIcon, ExportIcon } from "@phosphor-icons/react";
import type { ReactNode } from "react";
import { DocumentBreadcrumb } from "@/documents/document/document-breadcrumb";
import type { DocumentMode } from "@/documents/document/document-editors";
import { HEADER_ICON_BUTTON } from "@/documents/document/document-header-actions";
import { DocumentModeSwitch } from "@/documents/document/document-mode-switch";
import type { FileCrumb } from "@/documents/files/file-tree";
import { downloadMarkdown } from "@/documents/markdown/download-markdown";
import { usePaneBar } from "@/panes/frame/pane-header";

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
  readonly trail: readonly FileCrumb[];
}) {
  const name = trail.at(-1)?.name ?? "document";
  const bar = usePaneBar();
  return (
    <header
      className={cn(
        "flex h-11 shrink-0 items-center justify-between gap-2 border-border-subtle border-b pr-3 pl-4.5",
        bar.className
      )}
      data-pane-drag={bar.id ?? undefined}
    >
      <div className="flex min-w-0 items-center">
        {bar.lead}
        <DocumentBreadcrumb trail={trail} />
      </div>
      <div className="flex min-w-0 items-center gap-1">
        {status}
        <DocumentModeSwitch mode={mode} onMode={onMode} />
        <CopyButton
          className={HEADER_ICON_BUTTON}
          label="Copy Markdown"
          value={markdown}
        />
        <IconButton
          aria-label="Export Markdown"
          look="header"
          onClick={() => downloadMarkdown(name, markdown)}
        >
          <ExportIcon aria-hidden="true" />
        </IconButton>
        <DropdownMenu>
          <DropdownMenuTrigger
            render={<IconButton aria-label="More actions" look="header" />}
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
        {bar.trail}
      </div>
    </header>
  );
}
