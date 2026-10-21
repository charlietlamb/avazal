import { Button } from "@avazal/ui/components/button";
import { PlusIcon } from "@/components/mail/nav-icons";
import { ThreadTab } from "@/components/shell/thread-tab";
import { useMailNavigate } from "@/mail/mail-navigation";
import { useRunCommand } from "@/mail/use-run-command";
import { forgetTab, useThreadTabs } from "@/mail/use-thread-tabs";

export function ThreadTabs({ activeId }: { readonly activeId: string | null }) {
  const tabs = useThreadTabs();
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
        {tabs.map((tab) => (
          <ThreadTab
            active={tab.id === activeId}
            key={tab.id}
            onClose={() => close(tab.id)}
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
