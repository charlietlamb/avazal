import { cn } from "@avazal/ui/lib/utils";
import type { KeyboardEvent } from "react";
import type { ComposerAttachment } from "@/chat/composer/editor/composer-state";
import {
  TILE_COVER,
  TILE_RING,
} from "@/components/chat/composer/attachments/attachment-styles";

const COVER = "[data-attachment-cover]";

const coversBeside = (cover: HTMLElement) => {
  const covers = [
    ...(cover.closest("[data-attachments]")?.querySelectorAll(COVER) ?? []),
  ].filter((node): node is HTMLElement => node instanceof HTMLElement);
  const index = covers.indexOf(cover);
  return { next: covers[index + 1], previous: covers[index - 1] };
};

const STEP: Readonly<Record<string, "next" | "previous">> = {
  ArrowLeft: "previous",
  ArrowRight: "next",
};

export function AttachmentCover({
  attachment,
  onLeave,
  onOpen,
  onRemove,
}: {
  readonly attachment: ComposerAttachment;
  readonly onLeave: () => void;
  readonly onOpen: () => void;
  readonly onRemove: () => void;
}) {
  const keyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    const beside = coversBeside(event.currentTarget);
    const step = STEP[event.key];
    if (step !== undefined) {
      event.preventDefault();
      beside[step]?.focus();
      return;
    }
    if (event.key === "Backspace" || event.key === "Delete") {
      event.preventDefault();
      const neighbour = beside.next ?? beside.previous;
      if (neighbour === undefined) {
        onLeave();
      } else {
        neighbour.focus();
      }
      onRemove();
    }
  };
  return (
    <button
      aria-label={attachment.name}
      className={cn(
        TILE_COVER,
        attachment.state._tag === "Failed" ? TILE_RING.failed : TILE_RING.ready
      )}
      data-attachment-cover=""
      onClick={onOpen}
      onKeyDown={keyDown}
      type="button"
    />
  );
}
