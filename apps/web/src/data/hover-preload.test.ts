import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import type { Workspace } from "@avazal/schema/chat/chat";
import type { ChatWorkspaceId, ConversationId } from "@avazal/schema/chat/ids";
import { DocumentId } from "@avazal/schema/documents/documents";
import { QueryClient, type QueryKey } from "@tanstack/react-query";
import {
  preloadChat,
  warmWorkspaceOnce,
} from "@/chat/channels/conversation-prefetch";
import {
  conversationQuery,
  messagesQuery,
  workspacesQuery,
} from "@/chat/data/chat-queries";
import { API_DIRECTORY_BACKEND } from "@/chat/directory/directory-backend";
import { conversationMembersQuery } from "@/chat/directory/directory-queries";
import { API_SURFACES_BACKEND } from "@/chat/surfaces/surfaces-backend";
import { bookmarksQuery } from "@/chat/surfaces/surfaces-queries";
import { documentsQuery } from "@/documents/api/documents-queries";
import { warmFiles } from "@/documents/files/warm-files";
import { preloadMail } from "@/mail/data/mail-prefetch";
import { inboxQuery } from "@/mail/data/mail-queries";
import { mailView } from "@/mail/data/mail-search";
import {
  aiSettingsQuery,
  fullOrganizationQuery,
  mailboxesQuery,
  organizationSettingsQuery,
  schedulingPreferencesQuery,
} from "@/settings/api/settings-queries";
import { warmSettings } from "@/settings/warm-settings";

const HOUR_AGO = () => Date.now() - 60 * 60_000;
const CONVERSATIONS = 200;
const THREADS = 200;
const FILES = 70;
const IMAGES_PER_PAGE = 12;

const requests: string[] = [];
const globals = {
  fetch: globalThis.fetch,
  Image: globalThis.Image,
  window: globalThis.window,
};

class CountedImage {
  set src(source: string) {
    requests.push(source);
  }
}

beforeEach(() => {
  globalThis.fetch = ((input: RequestInfo | URL) => {
    requests.push(String(input));
    return new Promise<Response>(() => undefined);
  }) as typeof fetch;
  globalThis.Image = CountedImage as unknown as typeof Image;
  globalThis.window = {
    requestIdleCallback: (run: () => void) => {
      queueMicrotask(run);
      return 0;
    },
    cancelIdleCallback: () => undefined,
  } as unknown as typeof globalThis.window;
});

afterEach(() => {
  Object.assign(globalThis, globals);
});

const settle = () => Bun.sleep(10);

const hover = async (run: () => Promise<unknown> | undefined) => {
  await settle();
  requests.length = 0;
  run()?.catch(() => undefined);
  await settle();
  return requests.length;
};

const seed = (
  client: QueryClient,
  queryKey: QueryKey,
  data: unknown,
  updatedAt = Date.now()
) => client.setQueryData(queryKey, data, { updatedAt });

const workspaceId = "chws_hover" as ChatWorkspaceId;
const workspace = {
  id: workspaceId,
  capabilities: { bookmarks: true, canvases: true, lists: true },
} as unknown as Workspace;
const conversationIds = Array.from(
  { length: CONVERSATIONS },
  (_, index) => `chcv_${index}` as ConversationId
);
const fileTab = (kind: "canvas" | "list", index: number) => ({
  kind,
  label: "",
  fileId: `F_${kind}_${index}`,
});

const chatClient = (cached: boolean) => {
  const client = new QueryClient();
  seed(client, workspacesQuery.queryKey, [{ workspace }]);
  for (const id of conversationIds) {
    seed(client, messagesQuery(workspaceId, id).queryKey, {
      messages: Array.from({ length: IMAGES_PER_PAGE }, (_, index) => ({
        files: [
          { id: `${id}_${index}`, mimeType: "image/png", deletedAt: null },
        ],
      })),
    });
    if (cached) {
      seed(
        client,
        conversationQuery(workspaceId, id).queryKey,
        {
          conversation: {
            tabs: [0, 1, 2].map((index) => fileTab("canvas", index)),
          },
        },
        HOUR_AGO()
      );
      seed(
        client,
        bookmarksQuery(API_SURFACES_BACKEND, workspaceId, id, true).queryKey,
        [],
        HOUR_AGO()
      );
      seed(
        client,
        conversationMembersQuery(API_DIRECTORY_BACKEND, workspaceId, id)
          .queryKey,
        [],
        HOUR_AGO()
      );
    }
  }
  warmWorkspaceOnce(client, workspace);
  return client;
};

const hoverRow = (client: QueryClient, conversation: ConversationId) =>
  hover(() =>
    preloadChat(client, { workspace: workspaceId, conversation }, true)
  );

describe("requests per hover", () => {
  test("a chat sidebar row warms only the hovered conversation's missing reads", async () => {
    const client = chatClient(false);
    expect(await hoverRow(client, conversationIds[7])).toBe(3);
  });

  test("hovering a chat row already in the cache sends nothing, however stale", async () => {
    const client = chatClient(true);
    expect(await hoverRow(client, conversationIds[8])).toBe(0);
    expect(await hoverRow(client, conversationIds[8])).toBe(0);
  });

  test("opening a chat row still warms its images", async () => {
    const client = chatClient(true);
    const opened = await hover(() =>
      preloadChat(
        client,
        { workspace: workspaceId, conversation: conversationIds[9] },
        false
      )
    );
    expect(opened).toBeGreaterThan(IMAGES_PER_PAGE / 2);
  });

  test("settings warms its fixed reads once, then hovers send nothing", async () => {
    const cold = new QueryClient();
    expect(await hover(() => warmSettings(cold, true))).toBeLessThanOrEqual(6);
    const cached = new QueryClient();
    for (const { queryKey } of [
      organizationSettingsQuery,
      fullOrganizationQuery,
      mailboxesQuery,
      schedulingPreferencesQuery,
      aiSettingsQuery,
      workspacesQuery,
    ]) {
      seed(cached, queryKey, {}, HOUR_AGO());
    }
    expect(await hover(() => warmSettings(cached, true))).toBe(0);
    expect(await hover(() => warmSettings(cached, false))).toBeGreaterThan(0);
  });

  test("a mail thread link warms the thread and one batch of neighbours", async () => {
    const client = new QueryClient();
    const search = { tab: "needs_reply" as const, thread: "thr_7" };
    seed(client, inboxQuery(mailView(search)).queryKey, {
      mailboxes: [],
      threads: Array.from({ length: THREADS }, (_, index) => ({
        id: `thr_${index}`,
      })),
    });
    expect(
      await hover(() => {
        preloadMail(client, search, { cause: "preload" });
        return;
      })
    ).toBe(2);
  });

  test("a Files link warms the list and the open file, never every file", async () => {
    const client = new QueryClient();
    seed(
      client,
      documentsQuery().queryKey,
      Array.from({ length: FILES }, (_, index) => ({ id: `doc_${index}` }))
    );
    expect(
      await hover(() => {
        warmFiles(client, DocumentId.make("doc_3"));
        return;
      })
    ).toBe(1);
  });
});
