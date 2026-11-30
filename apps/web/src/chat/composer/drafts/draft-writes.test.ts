import { describe, expect, test } from "bun:test";
import { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import {
  plainText,
  type RichText,
} from "@avazal/schema/chat/messages/rich-text";
import type { ChatDraft, DraftKey } from "@avazal/schema/chat/messages/saved";
import type { DraftBody } from "@/chat/composer/drafts/draft-sync";
import {
  type DraftStore,
  writeDraft,
} from "@/chat/composer/drafts/draft-writes";

const text = (value: string): RichText => ({
  blocks: [{ _tag: "Section", inlines: [{ _tag: "Text", text: value }] }],
});

const seeded = (seed: number) => {
  let state = seed;
  return () => {
    state = (state * 48_271) % 2_147_483_647;
    return state / 2_147_483_647;
  };
};

const sleep = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));

const world = (random: () => number, key: DraftKey) => {
  let pending = 0;
  const lag = async () => {
    pending += 1;
    await sleep(Math.floor(random() * 6));
    pending -= 1;
  };
  const settled = async () => {
    do {
      await sleep(1);
    } while (pending > 0);
  };
  const state = {
    slack: null as string | null,
    server: null as string | null,
    cache: null as string | null,
  };
  const store: DraftStore = {
    writeSlack: async (content) => {
      await lag();
      const listed = state.slack;
      await lag();
      if (content === null) {
        state.slack = listed === null ? state.slack : null;
        return "avazal";
      }
      state.slack = plainText(content);
      return "slack";
    },
    save: async (body, source) => {
      await lag();
      state.server = plainText(body.content);
      return {
        ...key,
        ...body,
        source,
        updatedAt: new Date(0),
      } satisfies ChatDraft;
    },
    remove: async () => {
      await lag();
      state.server = null;
    },
    cache: (draft) => {
      state.cache = plainText(draft.content);
    },
  };
  const flush = (value: string | null) => {
    if (value === null) {
      state.cache = null;
    }
    const body: DraftBody | null =
      value === null ? null : { content: text(value), files: [] };
    writeDraft(key, body, store);
  };
  return { state, flush, settled };
};

describe("draft writes", () => {
  test("a send right after a save leaves no draft behind", async () => {
    const key: DraftKey = {
      conversationId: ConversationId.make("chcv_team"),
      threadRootId: null,
    };
    const { state, flush, settled } = world(() => 0.99, key);
    flush("honestly a facinating read");
    flush(null);
    await settled();
    expect(state).toEqual({ slack: null, server: null, cache: null });
  });

  test("fuzz: Slack, the server and the cache end on the last flush", async () => {
    const failures: string[] = [];
    await Promise.all(
      Array.from({ length: 300 }, async (_, seed) => {
        const random = seeded(seed + 1);
        const key: DraftKey = {
          conversationId: ConversationId.make(`chcv_${seed}`),
          threadRootId:
            random() < 0.5 ? null : ExternalId.make(`1700000000.${seed}`),
        };
        const { state, flush, settled } = world(random, key);
        const steps = 2 + Math.floor(random() * 8);
        let last: string | null = null;
        for (let step = 0; step < steps; step += 1) {
          last = random() < 0.3 ? null : `draft ${seed}.${step}`;
          flush(last);
          await sleep(Math.floor(random() * 8));
        }
        await settled();
        const expected = { slack: last, server: last, cache: last };
        if (JSON.stringify(state) !== JSON.stringify(expected)) {
          failures.push(
            `seed ${seed}: wanted ${JSON.stringify(expected)}, got ${JSON.stringify(state)}`
          );
        }
      })
    );
    expect(failures).toEqual([]);
  });
});
