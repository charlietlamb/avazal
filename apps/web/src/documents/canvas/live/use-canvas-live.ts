import type { Document } from "@avazal/schema/documents/documents";
import { useEffect, useState } from "react";
import { CONNECTABLE } from "@/chat/connect/provider-display";
import type { CanvasSyncState } from "@/documents/canvas/canvas-sync-status";
import { useCanvasRebase } from "@/documents/canvas/live/use-canvas-rebase";
import { useCanvasSync } from "@/documents/canvas/live/use-canvas-sync";
import type { useDocumentForm } from "@/documents/document/use-document-form";
import { useOnline } from "@/documents/use-online";
import { startChatConnect } from "@/errors/show-error-toast";

const SHOW_SYNCING_AFTER_MS = 1000;

type Session = ReturnType<typeof useDocumentForm>;

function useLasting(active: boolean, ms: number) {
  const [lasting, setLasting] = useState(false);
  const [previous, setPrevious] = useState(active);
  if (previous !== active) {
    setPrevious(active);
    setLasting(false);
  }
  useEffect(() => {
    if (!active) {
      return;
    }
    const timer = setTimeout(() => setLasting(true), ms);
    return () => clearTimeout(timer);
  }, [active, ms]);
  return active && lasting;
}

function useLiveDrafts(session: Session) {
  const [live, setLive] = useState<ReadonlySet<string>>(() => new Set());
  const saved = session.save.data?.draft?.revisionId;
  const add = (revisionId: string) =>
    setLive((current) => new Set(current).add(revisionId));
  return {
    has: (revisionId: string) => live.has(revisionId) || revisionId === saved,
    add,
  };
}

export function useCanvasLive(document: Document, session: Session) {
  const online = useOnline();
  const saved = !(
    session.dirty ||
    session.save.isPending ||
    session.save.isError
  );
  const liveDrafts = useLiveDrafts(session);
  const rebase = useCanvasRebase({
    document,
    live: document.draft !== null && liveDrafts.has(document.draft.revisionId),
    markdown: session.markdown,
    onRebased: (result, expected) => {
      if (result.draft !== null) {
        liveDrafts.add(result.draft.revisionId);
      }
      session.accept(result, expected);
    },
    saved,
  });
  const sync = useCanvasSync(document, rebase.paused);
  const busy =
    !saved ||
    sync.pending ||
    (sync.stale && !rebase.paused) ||
    (document.draft !== null && !sync.failed);
  const syncing = useLasting(busy, SHOW_SYNCING_AFTER_MS);
  const paused = rebase.paused || sync.conflict;
  let state: CanvasSyncState = { _tag: "Synced" };
  if (syncing) {
    state = { _tag: "Syncing" };
  }
  if (sync.failed || rebase.failed || session.save.isError) {
    state = {
      _tag: "Failed",
      label: "Couldn't sync",
      action: "Retry",
      onAction: () => {
        if (session.save.isError) {
          session.save.mutate(session.markdown);
        }
        rebase.retry();
        sync.retry();
      },
    };
  }
  if (document.source?.canWrite === false) {
    state = {
      _tag: "Failed",
      label: "Reconnect Slack to sync",
      action: "Reconnect",
      onAction: () => startChatConnect(CONNECTABLE),
    };
  }
  if (!online) {
    state = { _tag: "Offline" };
  }
  return { operation: sync.operation, paused, saved, state };
}
