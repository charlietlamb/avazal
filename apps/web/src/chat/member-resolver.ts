import type { ChatWorkspaceId } from "@avazal/schema/chat-ids";

const FLUSH_MS = 60;
const BATCH = 100;

type Send = (
  workspaceId: ChatWorkspaceId,
  memberIds: readonly string[]
) => Promise<unknown>;

interface Scheduler {
  readonly schedule: (run: () => void, ms: number) => void;
}

export const createMemberResolver = (
  send: Send,
  scheduler: Scheduler = { schedule: (run, ms) => setTimeout(run, ms) }
) => {
  const requested = new Set<string>();
  const pending = new Map<ChatWorkspaceId, Set<string>>();
  let scheduled = false;

  const flush = () => {
    scheduled = false;
    for (const [workspaceId, ids] of pending) {
      const all = [...ids];
      for (let at = 0; at < all.length; at += BATCH) {
        send(workspaceId, all.slice(at, at + BATCH)).catch(() => {
          for (const id of all) {
            requested.delete(`${workspaceId}:${id}`);
          }
        });
      }
    }
    pending.clear();
  };

  return (workspaceId: ChatWorkspaceId, memberId: string) => {
    const key = `${workspaceId}:${memberId}`;
    if (requested.has(key)) {
      return;
    }
    requested.add(key);
    const ids = pending.get(workspaceId) ?? new Set<string>();
    ids.add(memberId);
    pending.set(workspaceId, ids);
    if (!scheduled) {
      scheduled = true;
      scheduler.schedule(flush, FLUSH_MS);
    }
  };
};
