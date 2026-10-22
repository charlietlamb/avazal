import { Button } from "@avazal/ui/components/button";
import { type RefObject, useLayoutEffect, useRef, useState } from "react";
import { ContactAvatar } from "@/components/mail/contact-avatar";
import { CloseIcon, PlusIcon } from "@/components/mail/nav-icons";
import { TabOverflowMenu } from "@/components/shell/tab-overflow-menu";
import { ThreadTab } from "@/components/shell/thread-tab";
import { useMailNavigate } from "@/mail/mail-navigation";
import { fitTabs, TAB_GAP, tabSlots } from "@/mail/tab-fit";
import { useContactPhotos } from "@/mail/use-contact-photos";
import { useRunCommand } from "@/mail/use-run-command";
import { forgetTab, useThreadTabs } from "@/mail/use-thread-tabs";

function ComposeTab() {
  const navigate = useMailNavigate();
  return (
    <li
      className="flex h-7 shrink-0 items-center gap-2 rounded-sm bg-selected pr-2.5 pl-2 font-medium text-ink text-label leading-4"
      data-design="compose-tab"
      data-fixed
    >
      <span aria-current="page">New email</span>
      <button
        aria-label="Close new email"
        className="relative flex size-2.5 shrink-0 items-center justify-center text-ink-faint outline-none after:absolute after:-inset-1 hover:text-ink-muted focus-visible:ring-2 focus-visible:ring-ring/30"
        onClick={() => navigate({ compose: undefined })}
        type="button"
      >
        <CloseIcon />
      </button>
    </li>
  );
}

export interface OpenSend {
  readonly ownerEmail: string;
  readonly ownerName: string;
  readonly subject: string;
}

function SendTab({ send }: { readonly send: OpenSend }) {
  const navigate = useMailNavigate();
  return (
    <li
      className="flex h-7 min-w-0 max-w-60 shrink items-center gap-2 rounded-sm bg-selected pr-2.5 pl-2 font-medium text-ink text-label leading-4"
      data-design="thread-tab"
      data-fixed
    >
      <ContactAvatar
        className="rounded-xs"
        email={send.ownerEmail}
        name={send.ownerName}
        owner
        size="xs"
      />
      <span aria-current="page" className="truncate">
        {send.subject || "(no subject)"}
      </span>
      <button
        aria-label="Close scheduled email"
        className="relative flex size-2.5 shrink-0 items-center justify-center text-ink-faint outline-none after:absolute after:-inset-1 hover:text-ink-muted focus-visible:ring-2 focus-visible:ring-ring/30"
        onClick={() => navigate({ send: undefined })}
        type="button"
      >
        <CloseIcon />
      </button>
    </li>
  );
}

const fixedWidth = (list: HTMLUListElement) =>
  [...list.querySelectorAll<HTMLElement>("[data-fixed]")].reduce(
    (total, item) => total + item.offsetWidth + TAB_GAP,
    0
  );

function useTabSlots(
  nav: RefObject<HTMLElement | null>,
  list: RefObject<HTMLUListElement | null>,
  end: RefObject<HTMLElement | null>,
  count: number
) {
  const [slots, setSlots] = useState(Number.POSITIVE_INFINITY);
  useLayoutEffect(() => {
    const navElement = nav.current;
    const listElement = list.current;
    const endElement = end.current;
    const bar = navElement?.parentElement;
    if (!(navElement && listElement && endElement && bar)) {
      return;
    }
    const measure = () => {
      const barEnd =
        bar.getBoundingClientRect().right -
        Number.parseFloat(getComputedStyle(bar).paddingRight);
      const room =
        barEnd -
        endElement.offsetWidth -
        navElement.getBoundingClientRect().left -
        TAB_GAP;
      setSlots(tabSlots({ count, fixed: fixedWidth(listElement), room }));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(bar);
    observer.observe(endElement);
    return () => observer.disconnect();
  }, [nav, list, end, count]);
  return slots;
}

export function ThreadTabs({
  activeId,
  composing,
  end,
  send,
}: {
  readonly activeId: string | null;
  readonly composing: boolean;
  readonly end: RefObject<HTMLElement | null>;
  readonly send: OpenSend | null;
}) {
  const tabs = useThreadTabs();
  const nav = useRef<HTMLElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const slots = useTabSlots(nav, list, end, tabs.length);
  const { visible, hidden } = fitTabs(tabs, activeId, slots);
  const photos = useContactPhotos();
  const navigate = useMailNavigate();
  const run = useRunCommand();
  const close = (id: string) => {
    const next = forgetTab(id);
    if (id === activeId) {
      navigate({ thread: next ?? undefined });
    }
  };
  return (
    <nav
      aria-label="Open threads"
      className="flex min-w-0 items-center gap-0.5"
      ref={nav}
    >
      <ul className="flex min-w-0 items-center gap-0.5" ref={list}>
        {composing ? <ComposeTab /> : null}
        {send === null ? null : <SendTab send={send} />}
        {visible.map((tab) => (
          <ThreadTab
            active={tab.id === activeId}
            compact={hidden.length > 0}
            key={tab.id}
            onClose={() => close(tab.id)}
            photo={photos.get(tab.fromEmail.toLowerCase()) ?? null}
            tab={tab}
          />
        ))}
      </ul>
      {hidden.length > 0 ? (
        <TabOverflowMenu activeId={activeId} hidden={hidden} onClose={close} />
      ) : null}
      <Button
        aria-label="New email"
        className="text-ink-faint"
        onClick={() => run("compose.open")}
        size="mail-icon"
        variant="ghost"
      >
        <PlusIcon />
      </Button>
    </nav>
  );
}
