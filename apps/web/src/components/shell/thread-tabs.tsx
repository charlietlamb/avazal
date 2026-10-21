import { Button } from "@avazal/ui/components/button";
import { cn } from "@avazal/ui/lib/utils";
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
      data-design="thread-tab"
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

export function ThreadTabs({
  activeId,
  composing,
}: {
  readonly activeId: string | null;
  readonly composing: boolean;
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
