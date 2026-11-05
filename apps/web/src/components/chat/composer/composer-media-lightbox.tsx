import { formatSize } from "@avazal/schema/attachment";
import { Lightbox } from "@avazal/ui/components/lightbox";
import type { ComposerMediaItem } from "@/chat/composer/composer-media";
import { ComposerMediaStage } from "@/components/chat/composer/composer-media-stage";
import { useLightboxSteps } from "@/components/chat/video/use-lightbox-steps";

export function ComposerMediaLightbox({
  index,
  items,
  onClose,
  onIndex,
}: {
  readonly index: number | null;
  readonly items: readonly ComposerMediaItem[];
  readonly onClose: () => void;
  readonly onIndex: (index: number) => void;
}) {
  const open = index !== null;
  const shown = index ?? 0;
  const stepTo = useLightboxSteps({
    index: shown,
    onIndex,
    open,
    total: items.length,
  });
  const item = items[shown];
  if (item === undefined) {
    return null;
  }
  const { attachment } = item;
  return (
    <Lightbox label={attachment.name} onClose={onClose} open={open}>
      <Lightbox.Header>
        <Lightbox.Title meta={formatSize(attachment.size)}>
          {attachment.name}
        </Lightbox.Title>
        <Lightbox.Count index={shown} total={items.length} />
        <Lightbox.Close />
      </Lightbox.Header>
      <Lightbox.Stage onDismiss={onClose}>
        <Lightbox.Step direction="previous" onStep={stepTo(-1)} />
        <ComposerMediaStage item={item} key={attachment.id} />
        <Lightbox.Step direction="next" onStep={stepTo(1)} />
      </Lightbox.Stage>
    </Lightbox>
  );
}
