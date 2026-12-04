import { describe, expect, test } from "bun:test";
import { ChatWorkspaceId, ConversationId } from "@avazal/schema/chat/ids";
import { DocumentId } from "@avazal/schema/documents/documents";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterContextProvider,
} from "@tanstack/react-router";
import { act } from "react";
import { parseChatSearch } from "@/chat/search/parse-chat-search";
import { useOpenTab } from "@/tabs/navigation/use-open-tab";
import { useTabHref } from "@/tabs/navigation/use-tab-href";
import {
  CHAT_HOME_TAB,
  FILES_HOME_TAB,
  MAIL_HOME_TAB,
  type OpenTab,
  sectionTab,
  settingsTab,
} from "@/tabs/store/tab-schema";
import { renderHook, withDom } from "@/testing/render-hook";

const TABS: Record<string, OpenTab> = {
  settings: settingsTab("appearance"),
  unknownSettings: settingsTab("nowhere"),
  document: {
    id: DocumentId.make("doc_pilot"),
    kind: "document",
    title: "Pilot plan",
  },
  filesHome: FILES_HOME_TAB,
  chatHome: CHAT_HOME_TAB,
  chat: {
    id: "chcv_general",
    kind: "chat",
    conversationId: ConversationId.make("chcv_general"),
    workspaceId: ChatWorkspaceId.make("chws_acme"),
    title: "general",
    glyph: "channel",
    image: null,
  },
  calendar: sectionTab("calendar"),
  drafts: sectionTab("drafts"),
  scheduled: sectionTab("scheduled"),
  mailHome: MAIL_HOME_TAB,
  thread: {
    id: "thread_1",
    subject: "Hello",
    from: "Maya Chen",
    fromEmail: "maya@northwind.vc",
  },
};

const STARTS = [
  "/w",
  "/w?tab=needs-reply&thread=thread_0",
  "/dev/mail?tab=needs-reply",
  "/w/chat",
  "/w/chat?conversation=chcv_other&workspace=chws_acme&thread=1.2",
  "/dev/chat?tab=threads",
  "/w/files?document=doc_other",
  "/w/calendar",
];

const PATHS = [
  "/",
  "/w/chat",
  "/dev/chat",
  "/dev/mail",
  "/w/files",
  "/w/calendar",
  "/w/settings/$section",
];

const routerAt = (start: string) => {
  const root = createRootRoute();
  return createRouter({
    history: createMemoryHistory({ initialEntries: [start] }),
    parseSearch: parseChatSearch,
    routeTree: root.addChildren(
      PATHS.map((path) => createRoute({ getParentRoute: () => root, path }))
    ),
  });
};

type Router = ReturnType<typeof routerAt>;

const withRouter = <A,>(router: Router, hook: () => A) =>
  renderHook(hook, (children) => (
    <RouterContextProvider router={router}>{children}</RouterContextProvider>
  ));

const hrefsFrom = (start: string) =>
  withDom(async () => {
    const router = routerAt(start);
    await router.load();
    const rendered = await withRouter(router, useTabHref);
    const hrefOf = rendered.current();
    const hrefs = Object.fromEntries(
      Object.entries(TABS).map(([name, tab]) => [name, hrefOf(tab)])
    );
    await rendered.unmount();
    return hrefs;
  });

const openFrom = (start: string, tab: OpenTab | null) =>
  withDom(async () => {
    const router = routerAt(start);
    await router.load();
    const rendered = await withRouter(router, useOpenTab);
    await act(async () => {
      rendered.current()(tab);
      await Promise.resolve();
    });
    const href = router.history.location.href;
    await rendered.unmount();
    return href;
  });

describe("useTabHref", () => {
  for (const start of STARTS) {
    test(`links every tab kind from ${start}`, async () => {
      expect(await hrefsFrom(start)).toMatchSnapshot();
    });
  }
});

describe("useOpenTab", () => {
  for (const start of STARTS) {
    test(`opens every tab kind from ${start}`, async () => {
      const opened: Record<string, string> = {};
      for (const [name, tab] of Object.entries(TABS)) {
        opened[name] = await openFrom(start, tab);
      }
      opened.none = await openFrom(start, null);
      expect(opened).toMatchSnapshot();
    });
  }
});
