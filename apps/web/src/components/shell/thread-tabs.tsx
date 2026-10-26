import { Button } from "@avazal/ui/components/button";
import { cn } from "@avazal/ui/lib/utils";
import { useNavigate } from "@tanstack/react-router";
import {
  type MouseEvent,
  type ReactNode,
  type RefObject,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { ContactAvatar } from "@/components/mail/contact-avatar";
import { CloseIcon, ComposeIcon, PlusIcon } from "@/components/mail/nav-icons";
import { ChatStripTab } from "@/components/shell/chat-strip-tab";
import { SectionTab } from "@/components/shell/section-tab";
import { TabOverflowMenu } from "@/components/shell/tab-overflow-menu";
import {
  ACTIVE_TAB,
  TAB,
  TAB_CLOSE,
  TAB_TITLE,
} from "@/components/shell/tab-styles";
import { ThreadTab } from "@/components/shell/thread-tab";
import { useMailNavigate } from "@/mail/mail-navigation";
import { isChatTab, isSectionTab, type Section } from "@/mail/thread-tabs";
import { useContactPhotos } from "@/mail/use-contact-photos";
import { useOpenTab } from "@/mail/use-open-tab";
import { useRunCommand } from "@/mail/use-run-command";
import { forgetTab, useThreadTabs } from "@/mail/use-thread-tabs";

function ComposeTab() {
  const navigate = useMailNavigate();
  return (
    <li
      className={cn(TAB, ACTIVE_TAB, "w-auto shrink-0")}
      data-design="compose-tab"
    >
      <ComposeIcon className="shrink-0 text-ink-muted" />
      <span aria-current="page">New email</span>
      <button
        aria-label="Close new email"
        className={TAB_CLOSE}
        data-tab-close=""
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
    <li className={cn(TAB, ACTIVE_TAB)} data-design="thread-tab">
      <ContactAvatar
        className="rounded-xs"
        email={send.ownerEmail}
        name={send.ownerName}
        owner
        size="xs"
      />
      <span aria-current="page" className={TAB_TITLE}>
        {send.subject || "(no subject)"}
      </span>
      <button
        aria-label="Close scheduled email"
        className={TAB_CLOSE}
        data-tab-close=""
        onClick={() => navigate({ send: undefined })}
        type="button"
      >
        <CloseIcon />
      </button>
    </li>
  );
}

type ScrollEdges = "" | "start" | "end" | "start end";

const edgesOf = (strip: HTMLElement): ScrollEdges => {
  const start = strip.scrollLeft > 1;
  const end = strip.scrollLeft + strip.clientWidth < strip.scrollWidth - 1;
  if (start && end) {
    return "start end";
  }
  if (start) {
    return "start";
  }
  return end ? "end" : "";
};

function useScrollEdges(
  strip: RefObject<HTMLUListElement | null>,
  count: number
) {
  const [edges, setEdges] = useState<ScrollEdges>("");
  useLayoutEffect(() => {
    const element = strip.current;
    if (element === null || count === 0) {
      setEdges("");
      return;
    }
    const measure = () => setEdges(edgesOf(element));
    const sizes = new ResizeObserver(measure);
    sizes.observe(element);
    element.addEventListener("scroll", measure, { passive: true });
    measure();
    return () => {
      sizes.disconnect();
      element.removeEventListener("scroll", measure);
    };
  }, [strip, count]);
  return edges;
}

function useRevealActive(
  strip: RefObject<HTMLUListElement | null>,
  activeId: string | null,
  count: number
) {
  useLayoutEffect(() => {
    const element = strip.current;
    if (element === null || activeId === null || count === 0) {
      return;
    }
    const reveal = () =>
      element
        .querySelector("[aria-current=page]")
        ?.closest("li")
        ?.scrollIntoView({ block: "nearest", inline: "nearest" });
    const sizes = new ResizeObserver(reveal);
    sizes.observe(element);
    reveal();
    return () => sizes.disconnect();
  }, [strip, activeId, count]);
}

export function NewEmailTabButton() {
  const run = useRunCommand();
  return (
    <Button
      aria-label="New email"
      className="shrink-0 text-ink-faint"
      data-tab-new=""
      onClick={() => run("compose.open")}
      size="mail-icon"
      variant="ghost"
    >
      <PlusIcon />
    </Button>
  );
}

export function ThreadTabs({
  activeId,
  composing,
  newTab,
  section,
  send,
}: {
  readonly activeId: string | null;
  readonly composing: boolean;
  readonly newTab: ReactNode;
  readonly section: Section | null;
  readonly send: OpenSend | null;
}) {
  const tabs = useThreadTabs(section);
  const strip = useRef<HTMLUListElement>(null);
  const [frozen, setFrozen] = useState<number | null>(null);
  const count = tabs.length + (composing ? 1 : 0) + (send === null ? 0 : 1);
  const edges = useScrollEdges(strip, count);
  const shown = composing ? "compose" : (send?.subject ?? activeId);
  useRevealActive(strip, shown, count);
  const photos = useContactPhotos();
  const navigate = useMailNavigate();
  const openTab = useOpenTab();
  const navigateTo = useNavigate();
  const close = (id: string) => {
    const closing = tabs.find((tab) => tab.id === id);
    const next = forgetTab(id);
    if (id !== activeId || closing === undefined) {
      return;
    }
    if (next !== null) {
      openTab(next);
      return;
    }
    if (isChatTab(closing)) {
      navigateTo({
        to: "/chat",
        search: { workspace: closing.workspaceId },
      }).catch(() => undefined);
      return;
    }
    if (isSectionTab(closing)) {
      openTab(null);
      return;
    }
    navigate({ thread: undefined });
  };
  const closeFromTab = (id: string, event: MouseEvent<HTMLElement>) => {
    if (event.detail > 0 || event.button === 1) {
      const tab = event.currentTarget.closest("li");
      setFrozen(tab === null ? null : tab.getBoundingClientRect().width);
    }
    close(id);
  };
  const overflowing = edges !== "";
  return (
    <nav
      aria-label="Open threads"
      className="flex min-w-0 items-center gap-1.5"
      onPointerLeave={() => setFrozen(null)}
    >
      {count > 0 ? (
        <ul
          className="no-scrollbar scroll-fade-x flex min-w-0 items-center gap-1.5 overflow-x-auto"
          data-scroll={edges}
          onWheel={(event) => {
            if (Math.abs(event.deltaY) > Math.abs(event.deltaX)) {
              event.currentTarget.scrollLeft += event.deltaY;
            }
          }}
          ref={strip}
        >
          {tabs.map((tab) => {
            if (isSectionTab(tab)) {
              return (
                <SectionTab
                  active={tab.id === activeId}
                  key={tab.id}
                  onClose={(event) => closeFromTab(tab.id, event)}
                  section={tab.id}
                />
              );
            }
            if (isChatTab(tab)) {
              return (
                <ChatStripTab
                  active={tab.id === activeId}
                  key={tab.id}
                  onClose={(event) => closeFromTab(tab.id, event)}
                  style={
                    frozen === null
                      ? undefined
                      : { width: frozen, minWidth: frozen, flexShrink: 0 }
                  }
                  tab={tab}
                />
              );
            }
            return (
              <ThreadTab
                active={tab.id === activeId}
                key={tab.id}
                onClose={(event) => closeFromTab(tab.id, event)}
                photo={photos.get(tab.fromEmail.toLowerCase()) ?? null}
                style={
                  frozen === null
                    ? undefined
                    : { width: frozen, minWidth: frozen, flexShrink: 0 }
                }
                tab={tab}
              />
            );
          })}
          {send === null ? null : <SendTab send={send} />}
          {composing ? <ComposeTab /> : null}
        </ul>
      ) : null}
      {overflowing ? (
        <TabOverflowMenu activeId={activeId} onClose={close} tabs={tabs} />
      ) : null}
      {newTab}
    </nav>
  );
}
