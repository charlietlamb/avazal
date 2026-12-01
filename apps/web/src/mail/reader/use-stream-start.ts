import { useLayoutEffect, useRef, useState } from "react";
import { streamStart } from "@/mail/reader/stream-start";

const MEASURING = "[data-measuring]";
const REVEAL_FALLBACK_MS = 1000;

const place = (node: HTMLDivElement) => {
  const newest = node.querySelector("[data-newest]");
  if (!newest) {
    return;
  }
  const { height, top } = newest.getBoundingClientRect();
  node.scrollTop = streamStart({
    clientHeight: node.clientHeight,
    newestHeight: height,
    newestTop: top - node.getBoundingClientRect().top + node.scrollTop,
    scrollHeight: node.scrollHeight,
  });
};

export function useStreamStart() {
  const scroller = useRef<HTMLDivElement>(null);
  const [placed, setPlaced] = useState(false);
  useLayoutEffect(() => {
    const node = scroller.current;
    if (!node) {
      return;
    }
    const reveal = () => {
      place(node);
      setPlaced(true);
    };
    if (!node.querySelector(MEASURING)) {
      reveal();
      return;
    }
    const finish = () => {
      observer.disconnect();
      clearTimeout(fallback);
      reveal();
    };
    const observer = new MutationObserver(() => {
      if (!node.querySelector(MEASURING)) {
        finish();
      }
    });
    const fallback = setTimeout(finish, REVEAL_FALLBACK_MS);
    observer.observe(node, {
      attributeFilter: ["data-measuring"],
      childList: true,
      subtree: true,
    });
    return () => {
      observer.disconnect();
      clearTimeout(fallback);
    };
  }, []);
  return { placed, scroller };
}
