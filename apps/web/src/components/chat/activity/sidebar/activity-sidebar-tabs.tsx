import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@avazal/ui/components/overlays/tooltip";
import { Tabs } from "@avazal/ui/components/tabs/tabs";
import { ACTIVITY_TABS, type ShownActivityTab } from "@/chat/view/chat-view";
import {
  ACTIVITY_TAB_ICON,
  ACTIVITY_TAB_LABEL,
} from "@/components/chat/activity/activity-tab-meta";
import { ChatLink } from "@/components/chat/chat-link";

/* Five labelled tabs don't fit 252px, so only the active one keeps its label. */
export function ActivitySidebarTabs({
  active,
  countOf,
}: {
  readonly active: ShownActivityTab;
  readonly countOf: (tab: ShownActivityTab) => number | null;
}) {
  return (
    <Tabs
      aria-label="Notifications"
      className="mx-2 shrink-0 gap-3 px-2 shadow-rule"
      size="sm"
      variant="underline"
    >
      {ACTIVITY_TABS.map((tab) => {
        const count = countOf(tab) || null;
        const label = ACTIVITY_TAB_LABEL[tab];
        const shown = tab === active;
        return (
          <Tooltip key={tab}>
            <TooltipTrigger
              render={
                <Tabs.Tab
                  active={shown}
                  aria-label={label}
                  render={<ChatLink to={{ kind: "activity", tab }} />}
                />
              }
            >
              <span className="relative flex">
                <Tabs.Icon icon={ACTIVITY_TAB_ICON[tab]} />
                {count === null ? null : (
                  <Tabs.Count className="absolute -top-1.5 left-2.5 rounded-full bg-sidebar px-0.5 font-semibold text-3xs leading-3">
                    {Math.min(count, 99)}
                  </Tabs.Count>
                )}
              </span>
              {shown ? <Tabs.Label>{label}</Tabs.Label> : null}
            </TooltipTrigger>
            {shown ? null : <TooltipContent>{label}</TooltipContent>}
          </Tooltip>
        );
      })}
    </Tabs>
  );
}
