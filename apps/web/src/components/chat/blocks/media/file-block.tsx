import type { BlockProps } from "@/components/chat/blocks/block-props";
import { fileKindOf } from "@/components/chat/files/file-kind";
import { MediaRowCard } from "@/components/chat/media/media-row-card";

export function FileBlock({ block: { file } }: BlockProps<"file">) {
  const { icon: Glyph, tone } = fileKindOf(file.fileType ?? "");
  return (
    <MediaRowCard
      action={file.url === null ? null : { label: "Open", url: file.url }}
      detail={file.detail}
      tile={<Glyph className={tone} weight="bold" />}
      title={file.name}
      tone="quiet"
    />
  );
}
