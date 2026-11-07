import { commandItem } from "@/command-menu/command-item";
import { threadKey } from "@/command-menu/recent/recent-place-key";
import { useCommandSource } from "@/command-menu/sources/command-sources";
import { useListedViews } from "@/command-menu/sources/use-listed-views";
import { MenuMailGlyph } from "@/components/shell/command-menu/command-menu-glyphs";
import { CommandMenuIcon } from "@/components/shell/command-menu/command-menu-icon";
import { menuThreads, toViewThreads } from "@/mail/commands/command-menu-items";
import { useOpenTab } from "@/tabs/navigation/use-open-tab";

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
