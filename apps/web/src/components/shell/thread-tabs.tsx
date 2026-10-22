import { Button } from "@avazal/ui/components/button";
import { cn } from "@avazal/ui/lib/utils";
import { ContactAvatar } from "@/components/mail/contact-avatar";
import { CloseIcon, PlusIcon } from "@/components/mail/nav-icons";
import { ThreadTab } from "@/components/shell/thread-tab";
import { useMailNavigate } from "@/mail/mail-navigation";
import { useContactPhotos } from "@/mail/use-contact-photos";
import { useRunCommand } from "@/mail/use-run-command";
import { forgetTab, useThreadTabs } from "@/mail/use-thread-tabs";

function ComposeTab() {
  const navigate = useMailNavigate();
  return (
    <li
      className={cn(
        "flex h-7 shrink-0 items-center gap-2 rounded-sm bg-selected pr-2.5 pl-2 font-medium text-[13px] text-ink leading-4"
      )}
      data-design="compose-tab"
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
      className="flex h-7 min-w-0 max-w-60 shrink items-center gap-2 rounded-sm bg-selected pr-2.5 pl-2 font-medium text-[13px] text-ink leading-4"
      data-design="thread-tab"
    >
      <ContactAvatar
        className="rounded-[3px]"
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

export function ThreadTabs({
  activeId,
  composing,
  send,
}: {
  readonly activeId: string | null;
  readonly composing: boolean;
  readonly send: OpenSend | null;
}) {
  const tabs = useThreadTabs();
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
    >
      <ul className="flex min-w-0 items-center gap-0.5">
        {composing ? <ComposeTab /> : null}
        {send === null ? null : <SendTab send={send} />}
        {tabs.map((tab) => (
          <ThreadTab
            active={tab.id === activeId}
            key={tab.id}
            onClose={() => close(tab.id)}
            photo={photos.get(tab.fromEmail.toLowerCase()) ?? null}
            tab={tab}
          />
        ))}
      </ul>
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
