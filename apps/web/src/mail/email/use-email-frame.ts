import { observeResize } from "@avazal/ui/lib/state/observe-resize";
import {
  useCallback,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import {
  replaceMissingImages,
  watchMissingImages,
} from "@/mail/email/email-missing-images";
import { dimension } from "@/mail/email/email-surface";
import {
  cachedFrameSize,
  type FrameSize,
  framedWidth,
  frameLayout,
  rememberFrameSize,
} from "@/mail/email/frame-sizes";
import {
  openObjectOnClick,
  useOpenObjectLink,
} from "@/objects/use-open-object-link";

export const PAPER_MIN_WIDTH = 640;
export const PAPER_PADDING = 24;
const SETTLE_LIMIT_MS = 300;

export interface FrameDocument {
  readonly framed: boolean;
  readonly minWidth: number | null;
  readonly padding: number;
  readonly srcDoc: string;
  readonly version: string;
}

interface Shown {
  readonly size: FrameSize;
  readonly srcDoc: string;
  readonly version: string;
  readonly width: number;
}

const naturalWidthOf = (document: Document) => {
  const root = document.documentElement;
  const previous = root.style.width;
  root.style.width = "min-content";
  const width = root.scrollWidth;
  root.style.width = previous;
  return width;
};

const imageSettled = (image: HTMLImageElement) =>
  image.complete
    ? Promise.resolve()
    : new Promise<void>((resolve) => {
        image.addEventListener("load", () => resolve(), { once: true });
        image.addEventListener("error", () => resolve(), { once: true });
      });

const reservesBox = (image: HTMLImageElement) =>
  dimension(image, "width") !== undefined &&
  dimension(image, "height") !== undefined;

/* Images with both dimensions already hold their box, so only unsized ones can move the layout after reveal.
   fonts.ready also waits for the document's load event, so only fonts still loading are awaited. */
const settled = (document: Document) =>
  Promise.race([
    Promise.all([
      ...[...document.fonts]
        .filter((font) => font.status === "loading")
        .map((font) => font.loaded.catch(() => undefined)),
      ...[...document.images]
        .filter((image) => !reservesBox(image))
        .map(imageSettled),
    ]),
    new Promise((resolve) => setTimeout(resolve, SETTLE_LIMIT_MS)),
  ]);

/* The frame's load event waits for every image; the srcdoc document is measurable as soon as it is parsed. */
const whenParsed = (
  frame: HTMLIFrameElement,
  parsed: (document: Document) => void
) => {
  let handle = 0;
  const check = () => {
    const document = frame.contentDocument;
    if (
      document !== null &&
      document.URL === "about:srcdoc" &&
      document.readyState !== "loading"
    ) {
      parsed(document);
      return;
    }
    handle = requestAnimationFrame(check);
  };
  check();
  return () => cancelAnimationFrame(handle);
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

export function useEmailFrame({
  framed,
  minWidth,
  padding,
  srcDoc,
  version,
}: FrameDocument) {
  const host = useRef<HTMLDivElement>(null);
  const openObject = useOpenObjectLink();
  const frames = useRef(new Map<string, HTMLIFrameElement>());
  /* frameRef is a new callback each render; a parsed frame must not be measured again or every reveal re-renders. */
  const parsedFrames = useRef(new WeakSet<HTMLIFrameElement>());
  const latest = useRef(version);
  const [shown, setShown] = useState<Shown | null>(null);
  const available = () => host.current?.parentElement?.clientWidth ?? 0;

  useLayoutEffect(() => {
    latest.current = version;
  }, [version]);

  const hostRef = useCallback(
    (element: HTMLDivElement | null) => {
      host.current = element;
      if (element === null) {
        return;
      }
      const width = element.parentElement?.clientWidth ?? 0;
      const cached = cachedFrameSize(version, width);
      if (cached !== null) {
        setShown(
          (current) => current ?? { version, srcDoc, size: cached, width }
        );
      }
    },
    [version, srcDoc]
  );

  const layout = (frame: HTMLIFrameElement, document: Document) => {
    const width = available();
    const naturalWidth = naturalWidthOf(document);
    const floor = minWidth ?? width;
    const frameWidth = framed
      ? framedWidth(width, naturalWidth, floor, padding)
      : width;
    const { layoutWidth, zoom } = frameLayout(naturalWidth, frameWidth, floor);
    const previous = { width: frame.style.width, zoom: frame.style.zoom };
    frame.style.width = `${layoutWidth}px`;
    frame.style.zoom = String(zoom);
    const height = document.documentElement.scrollHeight;
    Object.assign(frame.style, previous);
    return { width, size: { height, naturalWidth, layoutWidth, zoom } };
  };

  const measure = async (
    frame: HTMLIFrameElement,
    measured: string,
    measuredDoc: string
  ) => {
    const document = frame.contentDocument;
    if (document === null) {
      return;
    }
    await settled(document);
    replaceMissingImages(document);
    if (latest.current !== measured) {
      return;
    }
    const { width, size } = layout(frame, document);
    rememberFrameSize(measured, width, size);
    setShown({ version: measured, srcDoc: measuredDoc, size, width });
  };

  const relayout = useEffectEvent(layout);
  const shownVersion = shown?.version ?? null;
  const shownWidth = shown?.width ?? 0;
  useEffect(() => {
    const frame = shownVersion ? frames.current.get(shownVersion) : undefined;
    const document = frame?.contentDocument;
    if (!(frame && document && shownVersion)) {
      return;
    }
    const resize = () => {
      if (document.readyState === "loading") {
        return;
      }
      if (available() !== shownWidth) {
        const relaid = relayout(frame, document);
        rememberFrameSize(shownVersion, relaid.width, relaid.size);
        setShown((current) =>
          current?.version === shownVersion
            ? { ...current, ...relaid }
            : current
        );
        return;
      }
      const height = document.documentElement.scrollHeight;
      setShown((current) =>
        current === null ||
        current.version !== shownVersion ||
        current.size.height === height
          ? current
          : { ...current, size: { ...current.size, height } }
      );
    };
    const container = host.current?.parentElement;
    const stopResize = observeResize(
      container
        ? [document.documentElement, container]
        : [document.documentElement],
      resize
    );
    const stopKeys = forwardKeys(document);
    const stopMissing = watchMissingImages(document);
    const openLink = openObjectOnClick(openObject);
    document.addEventListener("click", openLink);
    return () => {
      stopResize();
      stopKeys();
      stopMissing();
      document.removeEventListener("click", openLink);
    };
  }, [shownVersion, shownWidth, openObject]);

  const documents =
    shown === null || shown.version === version
      ? [{ srcDoc, version }]
      : [shown, { srcDoc, version }];

  return {
    host: hostRef,
    shown,
    documents,
    measuring: shown === null || shown.version !== version,
    frameRef:
      (frameVersion: string, frameDoc: string) =>
      (frame: HTMLIFrameElement | null) => {
        if (frame === null) {
          return;
        }
        frames.current.set(frameVersion, frame);
        if (parsedFrames.current.has(frame)) {
          return () => frames.current.delete(frameVersion);
        }
        const stop = whenParsed(frame, () => {
          parsedFrames.current.add(frame);
          if (frameVersion === latest.current) {
            measure(frame, frameVersion, frameDoc).catch(() => undefined);
          }
        });
        return () => {
          stop();
          frames.current.delete(frameVersion);
        };
      },
  };
}
