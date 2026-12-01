import { useLayoutEffect, useRef } from "react";
import { streamStart } from "@/mail/reader/stream-start";

export function useStreamStart() {
  const scroller = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const node = scroller.current;
    const newest = node?.querySelector("[data-newest]");
    if (!(node && newest)) {
      return;
    }
    const { height, top } = newest.getBoundingClientRect();
    node.scrollTop = streamStart({
      clientHeight: node.clientHeight,
      newestHeight: height,
      newestTop: top - node.getBoundingClientRect().top + node.scrollTop,
      scrollHeight: node.scrollHeight,
    });
  }, []);
  return scroller;
}
