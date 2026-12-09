import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import { Lightbox } from "@avazal/ui/components/lightbox/lightbox";
import { useKeymap } from "@avazal/ui/hooks/keyboard/use-keymap";
import { fileTitle } from "@/chat/media/file-kinds";
import type { MessageImage } from "@/components/chat/message/message-image-gallery";
import { FileLightboxHeader } from "@/components/chat/video/stage/file-lightbox-header";
import { LightboxItem } from "@/components/chat/video/stage/lightbox-item";

export function BlockImageLightbox({
  images,
  index: requestedIndex,
  message = null,
  onClose,
  onSelect,
  open,
}: {
  readonly images: readonly MessageImage[];
  readonly index: number;
  readonly message?: ChatMessage | null;
  readonly onClose: () => void;
  readonly onSelect: (index: number) => void;
  readonly open: boolean;
}) {
  const index = Math.min(requestedIndex, images.length - 1);
  const image = images[index];
  const step = (delta: -1 | 1) => {
    const next = index + delta;
    const destination = images[next];
    if (destination === undefined) {
      return true;
    }
    const focused = document.activeElement;
    const focusedStep = focused?.getAttribute("data-lightbox-step");
    const leavingFile =
      image !== undefined && !("block" in image) && "block" in destination;
    if (
      (focusedStep === "previous" && next === 0) ||
      (focusedStep === "next" && next === images.length - 1) ||
      (leavingFile && focused?.hasAttribute("data-file-lightbox-action"))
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
          event.target.closest("[data-lightbox]") &&
          event.target.closest("[data-video-player]") === null
        ),
      stop: true,
    }
  );
  if (image === undefined) {
    return null;
  }
  const title =
    "block" in image
      ? (image.block.title ?? (image.block.alt || "Image"))
      : fileTitle(image);
  return (
    <Lightbox label={title} onClose={onClose} open={open}>
      <Lightbox.Header>
        {"block" in image ? (
          <>
            <Lightbox.Title
              meta={image.block.alt === title ? null : image.block.alt}
            >
              {title}
            </Lightbox.Title>
            {images.length > 1 ? (
              <output className="sr-only">
                {title}, {index + 1} of {images.length}
              </output>
            ) : null}
          </>
        ) : (
          <FileLightboxHeader
            file={image}
            index={index}
            message={message}
            onClose={onClose}
            total={images.length}
          />
        )}
        <Lightbox.Close />
      </Lightbox.Header>
      <Lightbox.Stage onDismiss={onClose}>
        <Lightbox.Step
          direction="previous"
          label="Previous image"
          onStep={images[index - 1] === undefined ? null : () => step(-1)}
        />
        {"block" in image ? (
          <Lightbox.Image
            alt={image.block.alt}
            height={image.block.size?.height}
            key={image.src}
            src={image.src}
            width={image.block.size?.width}
          />
        ) : (
          <LightboxItem file={image} key={image.id} />
        )}
        <Lightbox.Step
          direction="next"
          label="Next image"
          onStep={images[index + 1] === undefined ? null : () => step(1)}
        />
      </Lightbox.Stage>
    </Lightbox>
  );
}
