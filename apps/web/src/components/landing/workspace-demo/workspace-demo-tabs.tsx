import { cn } from "@avazal/ui/lib/utils";
import { HashIcon } from "@/components/chat/chat-icons";
import { RailAgentsIcon } from "@/components/chat/rail/rail-icons";
import { CloseIcon } from "@/components/icons/app-icons";
import { TabFace } from "@/components/tabs/tab-face";
import { ACTIVE_TAB, TAB, TAB_LINK } from "@/components/tabs/tab-styles";

const TABS = [
  { id: "agent", title: "Agents", mark: <RailAgentsIcon /> },
  { id: "channel", title: "launch", mark: <HashIcon /> },
] as const;

export function WorkspaceDemoTabs({
  active,
}: {
  readonly active: (typeof TABS)[number]["id"];
}) {
  return (
    <div className="titlebar-strip flex h-10 min-w-0 shrink-0 items-center gap-1">
      {TABS.map(({ id, title, mark }) => (
        <div
          className={cn(TAB, "w-36 min-w-0", id === active && ACTIVE_TAB)}
          data-active={id === active || undefined}
          key={id}
        >
          <span className={TAB_LINK}>
            <TabFace active={id === active} mark={mark} title={title} />
          </span>
          {id === active ? (
            <CloseIcon className="size-3 shrink-0 text-icon" />
          ) : null}
        </div>
      ))}
    </div>
  );
}
