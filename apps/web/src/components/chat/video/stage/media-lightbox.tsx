import type {
  ChatFile,
  ChatMessage,
} from "@avazal/schema/chat/messages/message";
import { Lightbox } from "@avazal/ui/components/lightbox/lightbox";
import { useKeymap } from "@avazal/ui/hooks/keyboard/use-keymap";
import type { ReactNode } from "react";
import { fileTitle } from "@/chat/media/file-kinds";
import { FileLightboxHeader } from "@/components/chat/video/stage/file-lightbox-header";
import { handledElsewhere } from "@/lib/input/owns-its-keys";

const STEP_KEYS: Readonly<Record<string, -1 | 1>> = {
  ArrowLeft: -1,
  ArrowRight: 1,
};

const insidePlayer = (event: KeyboardEvent) =>
  event.target instanceof Element &&
  event.target.closest("[data-video-player]") !== null;

export function MediaLightbox({
  children,
  files,
  index,
  message,
  onClose,
  onIndex,
  open,
}: {
  readonly children: ReactNode;
  readonly files: readonly ChatFile[];
  readonly index: number;
  readonly message: ChatMessage | null;
  readonly onClose: () => void;
  readonly onIndex: (index: number) => void;
  readonly open: boolean;
}) {
  const file = files[index];
  const stepTo = (delta: -1 | 1) => {
    const next = index + delta;
    return next >= 0 && next < files.length ? () => onIndex(next) : null;
  };
  useKeymap(
    (event) => {
      const delta = STEP_KEYS[event.key];
      const step = delta === undefined ? null : stepTo(delta);
      step?.();
      return step !== null;
    },
    {
      capture: true,
      enabled: open && files.length > 1,
      ignore: (event) => handledElsewhere(event) || insidePlayer(event),
    }
  );
  if (file === undefined) {
    return null;
  }
  return (
    <Lightbox label={fileTitle(file)} onClose={onClose} open={open}>
      <Lightbox.Header>
        <FileLightboxHeader
          file={file}
          index={index}
          message={message}
          onClose={onClose}
          total={files.length}
        />
        <Lightbox.Close />
      </Lightbox.Header>
      <Lightbox.Stage onDismiss={onClose}>
        <Lightbox.Step direction="previous" onStep={stepTo(-1)} />
        {children}
        <Lightbox.Step direction="next" onStep={stepTo(1)} />
      </Lightbox.Stage>
    </Lightbox>
  );
}
