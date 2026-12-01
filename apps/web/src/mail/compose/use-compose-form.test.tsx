import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { ComposeDraft } from "@avazal/schema/mail/ai";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterContextProvider,
} from "@tanstack/react-router";
import { Schema } from "effect";
import { act, createRef } from "react";
import { DESIGN_COMPOSE } from "@/components/dev/design/design-side-data";
import { useComposeForm } from "@/mail/compose/use-compose-form";
import {
  createMailUiStore,
  type DraftHandle,
  MailUiContext,
  type ScheduledHandle,
} from "@/mail/state/use-mail-ui";
import { renderHook, withDom } from "@/testing/render-hook";

const [JORDAN, HIRING] = DESIGN_COMPOSE;

const encodeDraft = Schema.encodeSync(ComposeDraft);

interface Sent {
  readonly body: unknown;
  readonly method: string;
  readonly path: string;
}

const realFetch = globalThis.fetch;
let sent: Sent[] = [];

const respond = (path: string, init: RequestInit | undefined) => {
  const method = init?.method ?? "GET";
  if (method === "GET" || path.endsWith("/check")) {
    return new Promise<Response>(() => undefined);
  }
  const body = typeof init?.body === "string" ? JSON.parse(init.body) : null;
  sent.push({ body, method, path });
  const saved = method === "PUT" ? { ...encodeDraft(HIRING), ...body } : {};
  return Promise.resolve(Response.json(saved));
};

beforeEach(() => {
  sent = [];
  globalThis.fetch = Object.assign(
    (input: RequestInfo | URL, init?: RequestInit) =>
      respond(String(input), init),
    { preconnect: realFetch.preconnect }
  );
});

afterEach(() => {
  globalThis.fetch = realFetch;
});

const routerAt = (start: string) => {
  const root = createRootRoute();
  return createRouter({
    history: createMemoryHistory({ initialEntries: [start] }),
    routeTree: root.addChildren([
      createRoute({ getParentRoute: () => root, path: "/" }),
    ]),
  });
};

const settle = () =>
  act(async () => {
    for (let turn = 0; turn < 10; turn += 1) {
      await Promise.resolve();
    }
  });

const mount = async (draft: ComposeDraft | undefined) => {
  if (draft === undefined) {
    throw new Error("The design fixture has two compose drafts.");
  }
  const router = routerAt(`/?compose=${draft.id}`);
  await router.load();
  const editor = createRef<DraftHandle>();
  const scheduled = createRef<ScheduledHandle>();
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const rendered = await renderHook(
    () => useComposeForm(draft),
    (children) => (
      <RouterContextProvider router={router}>
        <QueryClientProvider client={queryClient}>
          <MailUiContext
            value={{ editor, scheduled, store: createMailUiStore() }}
          >
            {children}
          </MailUiContext>
        </QueryClientProvider>
      </RouterContextProvider>
    )
  );
  const handle = () => {
    if (editor.current === null) {
      throw new Error("The compose handle is not set.");
    }
    return editor.current;
  };
  return { handle, rendered, router };
};

describe("useComposeForm", () => {
  test("a draft without copies hides the copy rows until toggled", () =>
    withDom(async () => {
      const compose = await mount(HIRING);
      expect(compose.rendered.current().shown).toEqual({
        cc: false,
        bcc: false,
      });
      await act(() => {
        compose.rendered.current().toggle("cc");
        return Promise.resolve();
      });
      expect(compose.rendered.current().shown).toEqual({
        cc: true,
        bcc: false,
      });
      await compose.rendered.unmount();
    }));

  test("the handle can send only with a recipient", () =>
    withDom(async () => {
      const withRecipient = await mount(JORDAN);
      expect(withRecipient.handle().canSend()).toBe(true);
      expect(withRecipient.handle().gapPending()).toBe(false);
      await withRecipient.rendered.unmount();
      const withoutRecipient = await mount(HIRING);
      expect(withoutRecipient.handle().canSend()).toBe(false);
      await withoutRecipient.rendered.unmount();
    }));

  test("sending without a recipient asks for one and sends nothing", () =>
    withDom(async () => {
      const compose = await mount(HIRING);
      await act(() => {
        compose.rendered.current().attemptSend();
        return Promise.resolve();
      });
      expect(compose.rendered.current().notice).toBe("Add a recipient in To.");
      expect(sent).toEqual([]);
      await compose.rendered.unmount();
    }));

  test("text written through the handle fills the body without a save", () =>
    withDom(async () => {
      const compose = await mount(HIRING);
      await act(() => {
        compose.handle().write("Three engineers now.");
        return Promise.resolve();
      });
      expect(compose.rendered.current().form.state.values.body).toBe(
        "Three engineers now."
      );
      await compose.rendered.unmount();
      await settle();
      expect(sent).toEqual([]);
    }));

  test("discarding removes the draft and closes compose", () =>
    withDom(async () => {
      const compose = await mount(HIRING);
      await act(async () => {
        compose.rendered.current().discard();
        await Promise.resolve();
      });
      await settle();
      expect(sent.map(({ method, path }) => `${method} ${path}`)).toEqual([
        `DELETE /v1/mail/compose/${HIRING?.id}`,
      ]);
      expect(compose.router.state.location.search).toEqual({});
      await compose.rendered.unmount();
    }));

  test("sending without a subject asks first and sends nothing", () =>
    withDom(async () => {
      const compose = await mount(JORDAN);
      await act(() => {
        compose.rendered.current().attemptSend();
        return Promise.resolve();
      });
      expect(compose.rendered.current().subjectAsk).toBe(true);
      expect(sent).toEqual([]);
      await act(() => {
        compose.rendered.current().addSubject();
        return Promise.resolve();
      });
      expect(compose.rendered.current().subjectAsk).toBe(false);
      await compose.rendered.unmount();
    }));

  test("sending anyway carries on with the send", () =>
    withDom(async () => {
      const compose = await mount(JORDAN);
      await act(() => {
        compose.rendered.current().attemptSend();
        return Promise.resolve();
      });
      await act(() => {
        compose.rendered.current().sendWithoutSubject();
        return Promise.resolve();
      });
      await settle();
      expect(compose.rendered.current().subjectAsk).toBe(false);
      expect(sent.map(({ method }) => method)).toContain("POST");
      await compose.rendered.unmount();
    }));
});
