import { Lightbox } from "@avazal/ui/components/lightbox/lightbox";
import { useKeymap } from "@avazal/ui/hooks/keyboard/use-keymap";
import type { GalleryImage } from "@/components/chat/blocks/media/block-image-gallery";

export function BlockImageLightbox({
  images,
  index: requestedIndex,
  onClose,
  onSelect,
  open,
}: {
  readonly images: readonly GalleryImage[];
  readonly index: number;
  readonly onClose: () => void;
  readonly onSelect: (index: number) => void;
  readonly open: boolean;
}) {
  const index = Math.min(requestedIndex, images.length - 1);
  const step = (delta: -1 | 1) => {
    const next = index + delta;
    if (images[next] === undefined) {
      return true;
    }
    const focused = document.activeElement;
    const focusedStep = focused?.getAttribute("data-lightbox-step");
    if (
      (focusedStep === "previous" && next === 0) ||
      (focusedStep === "next" && next === images.length - 1)
    ) {
      focused?.closest<HTMLElement>("[data-lightbox]")?.focus();
    }
    onSelect(next);
    return true;
  };
  useKeymap(
    {
      left: () => step(-1),
      right: () => step(1),
    },
    {
      capture: true,
      enabled: open && images.length > 1,
      ignore: (event) =>
        event.defaultPrevented ||
        !(
          event.target instanceof Element &&
          event.target.closest("[data-lightbox]")
        ),
      stop: true,
    }
  );
  const image = images[index];
  if (image === undefined) {
    return null;
  }
  const { alt, size, title: caption } = image.block;
  const title = caption ?? (alt || "Image");
  return (
    <Lightbox label={title} onClose={onClose} open={open}>
      <Lightbox.Header>
        <Lightbox.Title meta={alt === title ? null : alt}>
          {title}
        </Lightbox.Title>
        {images.length > 1 ? (
          <output className="sr-only">
            {title}, {index + 1} of {images.length}
          </output>
        ) : null}
        <Lightbox.Close />
      </Lightbox.Header>
      <Lightbox.Stage onDismiss={onClose}>
        <Lightbox.Step
          direction="previous"
          label="Previous image"
          onStep={images[index - 1] === undefined ? null : () => step(-1)}
        />
        <Lightbox.Image
          alt={alt}
          height={size?.height}
          key={image.src}
          src={image.src}
          width={size?.width}
        />
        <Lightbox.Step
          direction="next"
          label="Next image"
          onStep={images[index + 1] === undefined ? null : () => step(1)}
        />
      </Lightbox.Stage>
    </Lightbox>
  );
}
