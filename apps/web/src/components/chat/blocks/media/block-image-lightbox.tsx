import { Lightbox } from "@avazal/ui/components/lightbox/lightbox";
import type { AppImageSize } from "@/chat/app-content/app-content";

export function BlockImageLightbox({
  alt,
  onClose,
  open,
  size,
  src,
  title,
}: {
  readonly alt: string;
  readonly onClose: () => void;
  readonly open: boolean;
  readonly size: AppImageSize | undefined;
  readonly src: string;
  readonly title: string;
}) {
  return (
    <Lightbox label={title} onClose={onClose} open={open}>
      <Lightbox.Header>
        <Lightbox.Title meta={alt === title ? null : alt}>
          {title}
        </Lightbox.Title>
        <Lightbox.Close />
      </Lightbox.Header>
      <Lightbox.Stage onDismiss={onClose}>
        <Lightbox.Image
          alt={alt}
          height={size?.height}
          src={src}
          width={size?.width}
        />
      </Lightbox.Stage>
    </Lightbox>
  );
}
