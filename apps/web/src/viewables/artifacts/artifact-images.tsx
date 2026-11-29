import type { ArtifactItem } from "@avazal/schema/agents/runs/artifacts";
import { artifactItemPath } from "@avazal/schema/agents/runs/artifacts-api";
import type { SummaryOf } from "@avazal/schema/refs/object-summary";
import { cn } from "@avazal/ui/lib/utils";
import { useState } from "react";
import { DownloadIcon } from "@/components/chat/chat-icons";
import { ImageUnavailable } from "@/components/chat/media/image-unavailable";
import { useImageLoad } from "@/components/chat/media/use-image-load";
import { ArtifactToolbar } from "@/viewables/artifacts/artifact-toolbar";
import { DownloadLink } from "@/viewables/artifacts/download-link";

function StageImage({
  item,
  src,
}: {
  readonly item: ArtifactItem;
  readonly src: string;
}) {
  const load = useImageLoad([src]);
  if (load.phase === "failed") {
    return <ImageUnavailable name={item.name} onRetry={load.retry} />;
  }
  return (
    <img
      alt={item.name}
      className="size-full rounded-sm object-contain"
      decoding="async"
      height={item.height}
      key={load.imageKey}
      width={item.width}
      {...load.image}
    />
  );
}

/* Paper V4: the screenshot set, one at a time with a strip to pick from. */
export function ArtifactImages({
  summary,
}: {
  readonly summary: SummaryOf<"Artifact">;
}) {
  const [index, setIndex] = useState(0);
  const item = summary.items[index];
  if (item === undefined) {
    return null;
  }
  const many = summary.items.length > 1;
  return (
    <div className="flex min-h-0 flex-1 flex-col" data-artifact-images="">
      <ArtifactToolbar className="pl-3.5">
        {many ? (
          <span className="shrink-0 text-ink-muted text-xs tabular-nums">
            {index + 1} of {summary.items.length}
          </span>
        ) : null}
        <span
          className={cn("truncate text-ink-faint text-xs", many && "pl-1.5")}
        >
          {item.name}
        </span>
        <span className="flex-1" />
        <DownloadLink
          href={artifactItemPath(summary.id, index, true)}
          name={item.name}
        >
          <DownloadIcon />
        </DownloadLink>
      </ArtifactToolbar>
      <div className="mx-2 flex min-h-0 flex-1 items-center justify-center rounded-md bg-alpha-4 p-6">
        <StageImage
          item={item}
          key={index}
          src={artifactItemPath(summary.id, index)}
        />
      </div>
      {many ? (
        <div className="flex shrink-0 gap-1.5 overflow-x-auto p-2">
          {summary.items.map((thumb, at) => (
            <button
              aria-label={thumb.name}
              aria-pressed={at === index}
              className={cn(
                "h-10 w-16 shrink-0 overflow-hidden rounded-sm bg-chip outline-none focus-visible:ring-2 focus-visible:ring-ring",
                at === index
                  ? "ring-[1.5px] ring-ink ring-inset"
                  : "opacity-80 hover:opacity-100"
              )}
              key={`${thumb.name}-${at}`}
              onClick={() => setIndex(at)}
              type="button"
            >
              <img
                alt=""
                className="size-full object-cover"
                height={40}
                loading="lazy"
                src={artifactItemPath(summary.id, at)}
                width={64}
              />
            </button>
          ))}
        </div>
      ) : (
        <div className="h-2 shrink-0" />
      )}
    </div>
  );
}
