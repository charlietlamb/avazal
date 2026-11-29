import { artifactItemPath } from "@avazal/schema/agents/runs/artifacts-api";
import { formatSize } from "@avazal/schema/mail/content/attachment";
import type { SummaryOf } from "@avazal/schema/refs/object-summary";
import { buttonVariants } from "@avazal/ui/lib/styles/buttons/button-variants";
import { FileIcon, FilePdfIcon } from "@phosphor-icons/react";
import { DownloadIcon } from "@/components/chat/chat-icons";

const PDF = "application/pdf";

/* Paper V4: a file is a download row, with the PDF itself below when it is one. */
export function ArtifactFile({
  summary,
}: {
  readonly summary: SummaryOf<"Artifact">;
}) {
  const item = summary.items[0];
  if (item === undefined) {
    return null;
  }
  const pdf = item.mimeType === PDF;
  const Icon = pdf ? FilePdfIcon : FileIcon;
  return (
    <div
      className="flex min-h-0 flex-1 flex-col gap-2 p-2"
      data-artifact-file=""
    >
      <div className="flex h-13 shrink-0 items-center gap-2.5 rounded-md pr-2 pl-3 ring-1 ring-border ring-inset">
        <Icon className="size-4.5 shrink-0 text-icon" />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate font-medium text-ink text-label leading-5">
            {item.name}
          </span>
          <span className="truncate text-ink-faint text-xs leading-4">
            {[pdf ? "PDF" : item.mimeType, formatSize(item.size)].join(" · ")}
          </span>
        </span>
        <a
          className={buttonVariants({ variant: "line", size: "mail" })}
          download={item.name}
          href={artifactItemPath(summary.id, 0, true)}
        >
          <DownloadIcon />
          Download
        </a>
      </div>
      {pdf ? (
        <object
          aria-label={item.name}
          className="flex min-h-0 w-full flex-1 flex-col rounded-sm"
          data={`${artifactItemPath(summary.id, 0)}#view=FitH`}
          type={PDF}
        >
          <p className="p-6 text-ink-faint text-xs">
            This preview couldn't load. You can still download the file.
          </p>
        </object>
      ) : null}
    </div>
  );
}
