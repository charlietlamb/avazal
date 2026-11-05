import { commandItem } from "@/command-menu/command-item";
import { useCommandSource } from "@/command-menu/command-sources";
import { threadKey } from "@/command-menu/recent-place-key";
import { useListedViews } from "@/command-menu/use-listed-views";
import { MenuMailGlyph } from "@/components/shell/command-menu-glyphs";
import { CommandMenuIcon } from "@/components/shell/command-menu-icon";
import { menuThreads, toViewThreads } from "@/mail/command-menu-items";
import { useOpenTab } from "@/tabs/use-open-tab";

export function useMailPlacesSource() {
  const open = useOpenTab();
  const views = useListedViews(toViewThreads);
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
