import type { RunImage } from "@avazal/schema/agents/runs/image";
import { formatSize } from "@avazal/schema/mail/content/attachment";
import { Lightbox } from "@avazal/ui/components/lightbox/lightbox";
import { DialogPresence } from "@avazal/ui/components/ui/dialog/dialog-presence";
import { cn } from "@avazal/ui/lib/utils";
import { useState } from "react";
import { imageSrc } from "@/agents/run-image";
import {
  TILE_COVER,
  TILE_RING,
} from "@/components/chat/composer/attachments/attachment-styles";

interface Opened {
  readonly height: number;
  readonly image: RunImage;
  readonly width: number;
}

const byteSize = (image: RunImage) => Math.floor((image.data.length * 3) / 4);

export function UserImages({
  images,
}: {
  readonly images: readonly RunImage[];
}) {
  const [opened, setOpened] = useState<Opened | null>(null);
  const close = () => setOpened(null);
  return (
    <>
      <ul className="flex max-w-4/5 flex-wrap justify-end gap-2">
        {images.map((image, index) => (
          <li
            className="group/tile relative size-24 shrink-0 overflow-hidden rounded-md bg-alpha-4"
            key={`${index}-${image.name}`}
          >
            <button
              aria-label={`Open ${image.name}`}
              className="size-full cursor-zoom-in"
              onClick={(event) => {
                const shown = event.currentTarget.querySelector("img");
                setOpened({
                  image,
                  width: shown?.naturalWidth ?? 0,
                  height: shown?.naturalHeight ?? 0,
                });
              }}
              title={image.name}
              type="button"
            >
              <img
                alt=""
                className="size-full object-cover"
                draggable={false}
                height={96}
                src={imageSrc(image)}
                width={96}
              />
              <span aria-hidden className={cn(TILE_COVER, TILE_RING.ready)} />
            </button>
          </li>
        ))}
      </ul>
      <DialogPresence value={opened}>
        {(shown) => (
          <Lightbox label={shown.image.name} onClose={close}>
            <Lightbox.Header>
              <Lightbox.Title meta={formatSize(byteSize(shown.image))}>
                {shown.image.name}
              </Lightbox.Title>
              <Lightbox.Close />
            </Lightbox.Header>
            <Lightbox.Stage onDismiss={close}>
              <img
                alt={shown.image.name}
                className="h-auto max-h-full w-auto max-w-full rounded-md object-contain"
                height={shown.height}
                src={imageSrc(shown.image)}
                width={shown.width}
              />
            </Lightbox.Stage>
          </Lightbox>
        )}
      </DialogPresence>
    </>
  );
}
