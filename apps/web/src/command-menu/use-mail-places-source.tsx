import { useQueries } from "@tanstack/react-query";
import { commandItem } from "@/command-menu/command-item";
import { useCommandMenuWanted } from "@/command-menu/command-menu-state";
import { useCommandSource } from "@/command-menu/command-sources";
import { threadKey } from "@/command-menu/recent-place-key";
import { MenuMailGlyph } from "@/components/shell/command-menu-glyphs";
import { CommandMenuIcon } from "@/components/shell/command-menu-icon";
import { menuThreads, toViewThreads } from "@/mail/command-menu-items";
import { inboxQuery } from "@/mail/mail-queries";
import { LISTED_VIEWS } from "@/mail/mail-view";
import { useOpenTab } from "@/tabs/use-open-tab";

export function useMailPlacesSource() {
  const wanted = useCommandMenuWanted();
  const open = useOpenTab();
  const views = useQueries({
    queries: LISTED_VIEWS.map((view) => ({
      ...inboxQuery(view),
      enabled: wanted,
    })),
    combine: toViewThreads,
  });
  useCommandSource({
    app: "mail",
    scope: "global",
    build: () => [
      {
        heading: "Threads",
        kind: "places",
        shown: "searching",
        items: menuThreads(views).map((thread) =>
          commandItem({
            key: threadKey(thread.key),
            label: thread.subject,
            hint: thread.meta,
            icon: <CommandMenuIcon icon={MenuMailGlyph} />,
            onSelect: () => open(thread.tab),
            tab: thread.tab,
          })
        ),
      },
    ],
  });
}
