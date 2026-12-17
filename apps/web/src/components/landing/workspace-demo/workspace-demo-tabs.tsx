import { cn } from "@avazal/ui/lib/utils";
import { HashIcon } from "@/components/chat/chat-icons";
import { RailAgentsIcon } from "@/components/chat/rail/rail-icons";
import { CloseIcon } from "@/components/icons/app-icons";
import { NewTabButton } from "@/components/tabs/strip/new-tab-button";
import { TabFace } from "@/components/tabs/tab-face";
import { ACTIVE_TAB, TAB, TAB_LINK } from "@/components/tabs/tab-styles";

const TABS = [
  { title: "Agents", mark: <RailAgentsIcon /> },
  { title: "launch", mark: <HashIcon /> },
] as const;

export function WorkspaceDemoTabs({
  channel,
}: {
  readonly channel: "engineering" | "launch" | null;
}) {
  return (
    <div className="titlebar-strip flex h-10 min-w-0 shrink-0 items-center gap-1">
      {TABS.map(({ title, mark }, index) => {
        const active = (channel !== null) === (index === 1);
        return (
          <div className={cn(TAB, "min-w-0", active && ACTIVE_TAB)} key={title}>
            <span className={TAB_LINK}>
              <TabFace
                active={active}
                mark={mark}
                title={index === 1 ? (channel ?? title) : title}
              />
            </span>
            {active ? (
              <CloseIcon className="size-3 shrink-0 text-icon" />
            ) : null}
          </div>
        );
      })}
      <NewTabButton onClick={() => undefined} />
    </div>
  );
}
