import { Badge } from "@avazal/ui/components/badge/badge";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@avazal/ui/components/overlays/tooltip";
import { Tabs } from "@avazal/ui/components/tabs/tabs";
import { cn } from "@avazal/ui/lib/utils";
import { ACTIVITY_TABS, type ShownActivityTab } from "@/chat/view/chat-view";
import {
  ACTIVITY_TAB_ICON,
  ACTIVITY_TAB_LABEL,
} from "@/components/chat/activity/activity-tab-meta";
import { ChatLink } from "@/components/chat/chat-link";

const LABELLED = "hidden @[23rem]:inline";
const COUNTED = "hidden @[26rem]:inline";
const DOTTED = "@[26rem]:hidden";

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
      className="@container mx-2 shrink-0 gap-2.5 px-2 shadow-rule"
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
              <Tabs.Icon icon={ACTIVITY_TAB_ICON[tab]} />
              <Tabs.Label className={cn(!shown && LABELLED)}>
                {label}
              </Tabs.Label>
              {count === null ? null : (
                <Tabs.Count
                  className={cn(
                    "-ml-0.5 text-2xs tabular-nums",
                    !shown && COUNTED
                  )}
                >
                  {count > 99 ? "99+" : count}
                </Tabs.Count>
              )}
              {count !== null && !shown ? (
                <Badge className={DOTTED} variant="dot" />
              ) : null}
            </TooltipTrigger>
            {shown ? null : (
              <TooltipContent>
                {count === null ? label : `${label} · ${count}`}
              </TooltipContent>
            )}
          </Tooltip>
        );
      })}
    </Tabs>
  );
}
