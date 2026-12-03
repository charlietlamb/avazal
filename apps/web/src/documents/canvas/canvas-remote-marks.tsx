import { ExternalId } from "@avazal/schema/chat/ids";
import { cn } from "@avazal/ui/lib/utils";
import { type RefObject, useLayoutEffect, useState } from "react";
import { memberName, memberSpeaker } from "@/chat/directory/chat-directory";
import { ChatAvatar } from "@/components/chat/members/chat-avatar";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import {
  blockCount,
  blockIndexes,
} from "@/documents/canvas/live/remote-blocks";

const OUTSET = 4;
const GUTTER = 14;
const NARROW = 900;

export interface RemoteLanding {
  readonly at: number;
  readonly texts: readonly string[];
}

interface Box {
  readonly height: number;
  readonly left: number;
  readonly top: number;
  readonly width: number;
}

const EDITOR = '[aria-label="Document editor"], [data-document-reader]';

const boxesOf = (
  container: HTMLElement,
  markdown: string,
  texts: readonly string[]
): Box[] => {
  const root = container.querySelector(EDITOR);
  if (root === null || root.children.length < blockCount(markdown)) {
    return [];
  }
  const frame = container.getBoundingClientRect();
  return blockIndexes(markdown, texts).flatMap((index) => {
    const block = root.children[index];
    if (block === undefined) {
      return [];
    }
    const rect = block.getBoundingClientRect();
    return [
      {
        top: rect.top - frame.top - OUTSET,
        left: rect.left - frame.left - OUTSET,
        width: rect.width + OUTSET * 2,
        height: rect.height + OUTSET * 2,
      },
    ];
  });
};

function EditorLabel({
  box,
  memberId,
  narrow,
}: {
  readonly box: Box;
  readonly memberId: string;
  readonly narrow: boolean;
}) {
  const { members } = useChatDirectory();
  const name = memberName(members, memberId);
  return (
    <span
      className="absolute flex items-center gap-2 whitespace-nowrap text-ink-faint text-xs"
      style={{
        top: box.top + OUTSET,
        right: `calc(100% - ${box.left + OUTSET - GUTTER}px)`,
      }}
      title={narrow ? `${name} · editing in Slack` : undefined}
    >
      {narrow ? null : <span>{name} · editing in Slack</span>}
      <ChatAvatar
        size="xs"
        speaker={memberSpeaker(members, ExternalId.make(memberId))}
      />
    </span>
  );
}

export function CanvasRemoteMarks({
  container,
  editor,
  landing,
  markdown,
}: {
  readonly container: RefObject<HTMLDivElement | null>;
  readonly editor: string | undefined;
  readonly landing: RemoteLanding | null;
  readonly markdown: string;
}) {
  const [boxes, setBoxes] = useState<Box[]>([]);
  const [narrow, setNarrow] = useState(false);
  const [settledAt, setSettledAt] = useState<number>();
  const at = landing?.at;
  const settled = settledAt === at;
  useLayoutEffect(() => {
    const element = container.current;
    if (element === null || landing === null) {
      return;
    }
    const measure = () => {
      setBoxes(boxesOf(element, markdown, landing.texts));
      setNarrow(element.getBoundingClientRect().width < NARROW);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [container, landing, markdown]);
  useLayoutEffect(() => {
    if (at === undefined) {
      return;
    }
    const frame = requestAnimationFrame(() => setSettledAt(at));
    return () => cancelAnimationFrame(frame);
  }, [at]);
  if (landing === null) {
    return null;
  }
  const first = boxes[0];
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0">
      {boxes.map((box) => (
        <div
          className={cn(
            "absolute rounded-sm bg-alpha-4",
            editor === undefined &&
              "transition-opacity duration-linger ease-out motion-reduce:hidden",
            editor === undefined && settled && "opacity-0"
          )}
          key={`${landing?.at}:${box.top}`}
          style={{
            top: box.top,
            left: box.left,
            width: box.width,
            height: box.height,
          }}
        />
      ))}
      {editor !== undefined && first !== undefined ? (
        <EditorLabel box={first} memberId={editor} narrow={narrow} />
      ) : null}
    </div>
  );
}
