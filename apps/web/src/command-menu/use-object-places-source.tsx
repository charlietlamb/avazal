import { useQueries } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import {
  useCommandMenuQuery,
  useCommandMenuWanted,
} from "@/command-menu/command-menu-state";
import { useCommandSource } from "@/command-menu/command-sources";
import { threadKey } from "@/command-menu/recent-place-key";
import { CommandMenuIcon } from "@/components/shell/command-menu-icon";
import { browserTimeZone } from "@/lib/browser-time-zone";
import { menuThreads, toViewThreads } from "@/mail/command-menu-items";
import { inboxQuery } from "@/mail/mail-queries";
import { LISTED_VIEWS } from "@/mail/mail-view";
import { objectKind } from "@/objects/object-kinds";
import { withPane } from "@/objects/object-pane-search";
import { useObjectSearch } from "@/search/use-object-search";

const OBJECT_LIMIT = 20;

const listedKeys = (results: Parameters<typeof toViewThreads>[0]) =>
  new Set(menuThreads(toViewThreads(results)).map(({ key }) => key));

export function useObjectPlacesSource() {
  const wanted = useCommandMenuWanted();
  const text = useCommandMenuQuery();
  const navigate = useNavigate();
  const found = useObjectSearch(text, OBJECT_LIMIT, wanted);
  const listed = useQueries({
    queries: LISTED_VIEWS.map((view) => ({
      ...inboxQuery(view),
      enabled: wanted,
    })),
    combine: listedKeys,
  });
  useCommandSource({
    scope: "global",
    build: () => [
      {
        heading: "Email and events",
        kind: "places",
        shown: "searching",
        items: found.flatMap((summary) => {
          if (
            summary._tag === "Conversation" ||
            summary._tag === "Document" ||
            listed.has(summary.id)
          ) {
            return [];
          }
          const kind = objectKind(summary);
          const Icon = kind.icon(summary);
          const label = kind.label(summary);
          const hint = kind.detail(summary, new Date(), browserTimeZone());
          return [
            {
              key:
                summary._tag === "MailThread"
                  ? threadKey(summary.id)
                  : summary.id,
              label,
              hint,
              icon: <CommandMenuIcon icon={Icon} />,
              keywords: [label, hint ?? "", text],
              onSelect: () =>
                navigate({ to: ".", search: withPane(summary.id) }),
            },
          ];
        }),
      },
    ],
  });
}
