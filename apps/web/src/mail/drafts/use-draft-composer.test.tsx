import { describe, expect, test } from "bun:test";
import type { ThreadDraft } from "@avazal/schema/mail/ai";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, createRef, useLayoutEffect } from "react";
import { createRoot } from "react-dom/client";
import {
  message,
  OWNER,
  thread,
} from "@/components/dev/mail/fixtures/mail-fixture-builders";
import { readyDraft } from "@/components/dev/mail/fixtures/mail-fixture-drafts";
import { DraftEditor } from "@/components/mail/drafts/draft-editor";
import { useDraftComposer } from "@/mail/drafts/use-draft-composer";
import type { DraftActions, MailActions } from "@/mail/state/mail-state";
import {
  createMailUiStore,
  type DraftHandle,
  MailUiContext,
  type ScheduledHandle,
} from "@/mail/state/use-mail-ui";
import { MailActionsProvider } from "@/mail/threads/mail-actions";
import { withDom } from "@/testing/render-hook";

const DANIEL = "Daniel Okafor <daniel@harbor.dev>";

const DRAFT = readyDraft("daniel", {
  body: "Hi Daniel, a {{gap:1}} extension works for us.",
  gaps: [{ id: 1, label: "extension length", question: "How long?" }],
  to: [DANIEL],
});

const DETAIL = thread("mthr_daniel", {
  draft: DRAFT,
  from: DANIEL,
  messages: [
    message("mmsg_daniel_1", {
      from: DANIEL,
      to: OWNER,
      sentAt: new Date(2026, 9, 19, 9),
      text: "Can we extend?",
    }),
  ],
  subject: "Pilot contract redlines",
  tab: "needs_reply",
});

const content = (draft: ThreadDraft) => {
  if (draft.status._tag !== "Ready") {
    throw new Error("The fixture draft is ready.");
  }
  return draft.status.draft;
};

interface Calls {
  readonly discarded: string[];
  readonly sent: string[];
}

const fakeDrafts = (calls: Calls): DraftActions => ({
  discard: (draftId) => {
    calls.discarded.push(draftId);
    return Promise.resolve();
  },
  keep: () => Promise.resolve(),
  request: () => undefined,
  requests: {},
  save: () => Promise.resolve(),
  send: (threadId) => {
    calls.sent.push(threadId);
    return Promise.resolve();
  },
});

type Composer = ReturnType<typeof useDraftComposer>;

function Host({
  onValue,
  stale,
}: {
  readonly onValue: (composer: Composer) => void;
  readonly stale: boolean;
}) {
  const composer = useDraftComposer({
    content: content(DRAFT),
    detail: DETAIL,
    draft: DRAFT,
    stale,
  });
  useLayoutEffect(() => {
    onValue(composer);
  }, [composer, onValue]);
  return (
    <section {...composer.focusWithin}>
      <DraftEditor {...composer.surface} stale={stale} />
    </section>
  );
}

const nextTask = () =>
  new Promise<void>((resolve) => {
    setTimeout(resolve);
  });

const mount = async ({ stale = false } = {}) => {
  const calls: Calls = { discarded: [], sent: [] };
  const store = createMailUiStore();
  const editor = createRef<DraftHandle>();
  const scheduled = createRef<ScheduledHandle>();
  const queryClient = new QueryClient();
  const container = document.createElement("div");
  const outside = document.createElement("button");
  document.body.append(container, outside);
  const root = createRoot(container);
  let latest: Composer | null = null;
  const actions = { drafts: fakeDrafts(calls) } as unknown as MailActions;
  await act(() => {
    root.render(
      <QueryClientProvider client={queryClient}>
        <MailActionsProvider actions={actions}>
          <MailUiContext value={{ editor, scheduled, store }}>
            <Host
              onValue={(value) => {
                latest = value;
              }}
              stale={stale}
            />
          </MailUiContext>
        </MailActionsProvider>
      </QueryClientProvider>
    );
    return Promise.resolve();
  });
  const surface = () => {
    const found = container.querySelector<HTMLElement>('[role="textbox"]');
    if (found === null) {
      throw new Error("The draft surface did not render.");
    }
    return found;
  };
  const run = (step: () => void) =>
    act(async () => {
      step();
      await nextTask();
    });
  return {
    calls,
    composer: () => {
      if (latest === null) {
        throw new Error("The composer has not rendered.");
      }
      return latest;
    },
    handle: () => {
      if (editor.current === null) {
        throw new Error("The draft handle is not set.");
      }
      return editor.current;
    },
    outside,
    presence: () => store.getState().draft,
    run,
    surface,
    unmount: () => run(() => root.unmount()),
  };
};

describe("useDraftComposer", () => {
  test("publishes draft presence as focus and gaps change", () =>
    withDom(async () => {
      const draft = await mount();
      expect(draft.presence()).toEqual({ focused: false, emptyGaps: 1 });
      expect(draft.composer().blocked).toBe(true);

      await draft.run(() => draft.surface().focus());
      expect(draft.composer().composing).toBe(true);
      expect(draft.presence()).toEqual({ focused: true, emptyGaps: 1 });

      await draft.run(() => draft.handle().fillGap("12 month"));
      expect(draft.presence()).toEqual({ focused: true, emptyGaps: 0 });
      expect(draft.composer().blocked).toBe(false);

      await draft.run(() => draft.outside.focus());
      expect(draft.composer().composing).toBe(false);
      expect(draft.presence()).toEqual({ focused: false, emptyGaps: 0 });

      await draft.unmount();
      expect(draft.presence()).toBeNull();
    }));

  test("a stale draft publishes no presence", () =>
    withDom(async () => {
      const draft = await mount({ stale: true });
      expect(draft.presence()).toBeNull();
      await draft.unmount();
    }));

  test("sending with an empty gap focuses the gap and sends nothing", () =>
    withDom(async () => {
      const draft = await mount();
      await draft.run(() => draft.composer().attemptSend());
      expect(draft.composer().note).not.toBeNull();
      expect(draft.calls.sent).toEqual([]);
      expect(draft.handle().gapPending()).toBe(true);
      await draft.unmount();
    }));

  test("the handle writes text, reports gaps and discards", () =>
    withDom(async () => {
      const draft = await mount();
      expect(draft.handle().canSend()).toBe(true);
      await draft.run(() => draft.surface().focus());
      expect(draft.handle().gapPending()).toBe(true);
      await draft.run(() => draft.handle().write("Thanks, Daniel."));
      expect(draft.surface().textContent).toContain("Thanks, Daniel.");
      await draft.run(() => draft.handle().discard());
      expect(draft.calls.discarded).toEqual([DRAFT.id]);
      await draft.unmount();
    }));
});
