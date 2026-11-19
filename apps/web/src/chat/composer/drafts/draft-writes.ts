import type { RichText } from "@avazal/schema/chat/messages/rich-text";
import type {
  ChatDraft,
  DraftKey,
  SavedSource,
} from "@avazal/schema/chat/messages/saved";
import type { DraftBody } from "@/chat/composer/drafts/draft-sync";

export interface DraftStore {
  readonly cache: (draft: ChatDraft) => void;
  readonly remove: () => Promise<unknown>;
  readonly save: (body: DraftBody, source: SavedSource) => Promise<ChatDraft>;
  readonly writeSlack: (content: RichText | null) => Promise<SavedSource>;
}

type Write = (superseded: () => boolean) => Promise<unknown>;

interface Lane {
  next: Write | null;
  version: number;
}

const IGNORE = () => undefined;
const lanes = new Map<string, Lane>();

const drain = async (id: string, lane: Lane) => {
  while (lane.next !== null) {
    const write = lane.next;
    const version = lane.version;
    lane.next = null;
    await write(() => lane.version !== version).catch(IGNORE);
  }
  lanes.delete(id);
};

const enqueue = (key: DraftKey, write: Write) => {
  const id = `${key.conversationId}:${key.threadRootId ?? ""}`;
  const lane = lanes.get(id);
  if (lane !== undefined) {
    lane.version += 1;
    lane.next = write;
    return;
  }
  const fresh: Lane = { next: write, version: 0 };
  lanes.set(id, fresh);
  drain(id, fresh).catch(IGNORE);
};

export const writeDraft = (
  key: DraftKey,
  body: DraftBody | null,
  store: DraftStore
) =>
  enqueue(key, async (superseded) => {
    if (body === null) {
      await store.writeSlack(null);
      await store.remove();
      return;
    }
    const source = await store.writeSlack(body.content);
    const draft = await store.save(body, source);
    if (!superseded()) {
      store.cache(draft);
    }
  });
