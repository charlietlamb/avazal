import { useEffect, useRef, useState } from "react";

interface FrameSize {
  readonly height: number;
  readonly naturalWidth: number;
}

const INITIAL: FrameSize = { height: 0, naturalWidth: 0 };

const naturalWidthOf = (document: Document) => {
  const root = document.documentElement;
  const previous = root.style.width;
  root.style.width = "min-content";
  const width = root.scrollWidth;
  root.style.width = previous;
  return width;
};

const forwardKeys = (frame: Document) => {
  const forward = (event: KeyboardEvent) => {
    const copy = new KeyboardEvent("keydown", {
      key: event.key,
      code: event.code,
      shiftKey: event.shiftKey,
      metaKey: event.metaKey,
      ctrlKey: event.ctrlKey,
      altKey: event.altKey,
      cancelable: true,
    });
    window.dispatchEvent(copy);
    if (copy.defaultPrevented) {
      event.preventDefault();
    }
  };
  frame.addEventListener("keydown", forward);
  return () => frame.removeEventListener("keydown", forward);
};

export function useEmailFrame(srcDoc: string) {
  const ref = useRef<HTMLIFrameElement>(null);
  const [size, setSize] = useState(INITIAL);

  useEffect(() => {
    const frame = ref.current;
    if (frame === null) {
      return;
    }
    let cleanup: () => void = () => undefined;
    const attach = () => {
      cleanup();
      const document = frame.contentDocument;
      if (document === null) {
        return;
      }
      const naturalWidth = naturalWidthOf(document);
      const update = () =>
        setSize({
          naturalWidth,
          height: document.documentElement.scrollHeight,
        });
      const observer = new ResizeObserver(update);
      observer.observe(document.documentElement);
      const stopKeys = forwardKeys(document);
      update();
      cleanup = () => {
        observer.disconnect();
        stopKeys();
      };
    };
    frame.addEventListener("load", attach);
    if (frame.contentDocument?.readyState === "complete") {
      attach();
    }
    return () => {
      frame.removeEventListener("load", attach);
      cleanup();
    };
  }, [srcDoc]);

  return { ref, size };
}
