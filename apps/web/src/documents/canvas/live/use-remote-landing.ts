import { useEffect, useRef, useState } from "react";
import type { RemoteLanding } from "@/documents/canvas/canvas-remote-marks";
import { remotelyChanged } from "@/documents/canvas/live/remote-blocks";

export function useRemoteLanding(head: string, buffer: string) {
  const previous = useRef({ head, buffer });
  const [landing, setLanding] = useState<RemoteLanding | null>(null);
  useEffect(() => {
    if (head !== previous.current.head) {
      const texts = remotelyChanged({
        before: previous.current.head,
        after: head,
        buffer: previous.current.buffer,
      });
      if (texts.length > 0) {
        setLanding({ at: Date.now(), texts });
      }
    }
    previous.current = { head, buffer };
  }, [head, buffer]);
  return landing;
}
