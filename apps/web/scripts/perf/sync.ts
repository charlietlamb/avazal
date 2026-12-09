import type { MessagePage } from "@avazal/schema/chat/api/read";
import {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat/ids";
import { ChatChangedFrame } from "@avazal/schema/chat/live-events";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import { QueryClient, QueryObserver } from "@tanstack/react-query";
import { Schema } from "effect";
import fc from "fast-check";
import { chatKeys } from "../../src/chat/data/chat-keys";
import { connectChatEvents } from "../../src/chat/realtime/chat-event-stream";
import {
  SYNC_SEED,
  sessions,
  simulateSession,
} from "../../src/chat/realtime/sync-simulation";
import type { EventStreamSource } from "../../src/lib/network/event-stream";

const SESSIONS = 1000;
const CONVERSATIONS = 50;
const ARRIVALS = 36_000;
const HISTORY = 50;
const SLICES = 6;

const tallySessions = async () => {
  const totals = { sessions: 0, events: 0, missed: 0, catchUps: 0 };
  await fc.assert(
    fc.asyncProperty(sessions, async ([scheduler, steps]) => {
      const result = await simulateSession(scheduler, steps);
      totals.sessions += 1;
      totals.events += result.events;
      totals.missed += result.missed.length;
      totals.catchUps += result.catchUps;
    }),
    { seed: SYNC_SEED, numRuns: SESSIONS }
  );
  return totals;
};

const workspaceId = ChatWorkspaceId.make("chws_bench");
const conversationAt = (index: number) => ConversationId.make(`chcv_${index}`);

const messageAt = (conversation: number, seq: number): ChatMessage => ({
  conversationId: conversationAt(conversation),
  id: ExternalId.make(`${seq}.0`),
  sentAt: new Date(Date.UTC(2026, 0, 1) + seq * 1000),
  author: { _tag: "Member", memberId: ExternalId.make("U0BENCH") },
  kind: "message",
  system: null,
  content: { blocks: [] },
  attachments: [],
  thread: null,
  editedAt: null,
  restricted: null,
  files: [],
  reactions: [],
  pinned: false,
  deletedAt: null,
});

const pageOf = (
  index: number,
  messages: readonly ChatMessage[]
): MessagePage => ({
  conversation: {
    id: conversationAt(index),
    workspaceId,
    externalId: ExternalId.make(`C${index}`),
    kind: "channel",
    name: `bench-${index}`,
    topic: null,
    purpose: null,
    dmMemberId: null,
    shared: "none",
    archived: false,
    readOnly: false,
    postingRestricted: false,
    threadsRestricted: false,
    tabs: [],
    huddle: null,
    latestMessageAt: messages.at(-1)?.sentAt ?? null,
  },
  messages,
  members: [],
  readCursor: null,
  hasOlder: true,
  hasNewer: false,
  backfilling: false,
});

const frameAt = (conversation: number, seq: number) =>
  JSON.stringify(
    Schema.encodeSync(ChatChangedFrame)({
      workspaceId,
      seq,
      events: [
        {
          seq,
          conversationId: conversationAt(conversation),
          event: {
            _tag: "message.upserted",
            conversationId: conversationAt(conversation),
            messageId: ExternalId.make(`${seq}.0`),
          },
          createdAt: new Date(Date.UTC(2026, 0, 1) + seq * 1000),
        },
      ],
      arrived: [
        {
          conversationId: conversationAt(conversation),
          messages: [messageAt(conversation, seq)],
          members: [],
        },
      ],
    })
  );

const heapMb = () => {
  Bun.gc(true);
  return process.memoryUsage().heapUsed / 1024 / 1024;
};

const longSession = () => {
  const queryClient = new QueryClient();
  const base = CONVERSATIONS * HISTORY;
  for (let conversation = 0; conversation < CONVERSATIONS; conversation += 1) {
    queryClient.setQueryData(
      chatKeys.messages(workspaceId, conversationAt(conversation)),
      pageOf(
        conversation,
        Array.from({ length: HISTORY }, (_, index) =>
          messageAt(conversation, conversation * HISTORY + index + 1)
        )
      )
    );
  }
  const stopReading = new QueryObserver(queryClient, {
    queryKey: chatKeys.messages(workspaceId, conversationAt(0)),
    enabled: false,
  }).subscribe(() => undefined);
  const source: EventStreamSource = {
    readyState: 1,
    addEventListener: () => undefined,
    close: () => undefined,
    onerror: null,
    onmessage: null,
    onopen: null,
  };
  const close = connectChatEvents({
    create: () => source,
    fetchProfile: () => Promise.reject(new Error("unused")),
    listEvents: () => Promise.resolve({ events: [], through: base }),
    queryClient,
    workspaceId,
  });
  let random = SYNC_SEED;
  const nextConversation = () => {
    random = (random * 1_103_515_245 + 12_345) % 2_147_483_648;
    return random % CONVERSATIONS;
  };
  const before = heapMb();
  const slice = ARRIVALS / SLICES;
  const sliceMicros: number[] = [];
  let spent = 0;
  for (let index = 1; index <= ARRIVALS; index += 1) {
    const data = frameAt(nextConversation(), base + index);
    const started = performance.now();
    source.onmessage?.({ data } as MessageEvent);
    spent += performance.now() - started;
    if (index % slice === 0) {
      sliceMicros.push((spent * 1000) / slice);
      spent = 0;
    }
  }
  const after = heapMb();
  const lengths = Array.from(
    { length: CONVERSATIONS },
    (_, conversation) =>
      queryClient.getQueryData<MessagePage>(
        chatKeys.messages(workspaceId, conversationAt(conversation))
      )?.messages.length ?? 0
  );
  close();
  stopReading();
  return {
    sliceMicros,
    heapGrowthMb: after - before,
    openWindow: lengths[0] ?? 0,
    largestIdleWindow: Math.max(...lengths.slice(1)),
  };
};

const fixed = (value: number) => value.toFixed(1);

const tally = await tallySessions();
console.log(
  `reconnect fuzz (seed ${SYNC_SEED}, ${tally.sessions} sessions): ${tally.events} events, ${tally.missed} missed (${fixed((tally.missed / tally.events) * 100)}%), ${tally.catchUps} catch-up requests`
);

const session = longSession();
console.log(
  `long session (${ARRIVALS} arrivals, ${CONVERSATIONS} conversations): µs/arrival by sixth ${session.sliceMicros.map(fixed).join(" / ")}`
);
console.log(
  `  heap growth ${fixed(session.heapGrowthMb)} MB, open window ${session.openWindow} messages, largest idle window ${session.largestIdleWindow} messages`
);
