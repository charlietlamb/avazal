import { List } from "@avazal/ui/components/list/list";
import { buttonVariants } from "@avazal/ui/lib/styles/buttons/button-variants";
import { ArrowBendUpLeftIcon } from "@phosphor-icons/react";
import { useInfiniteQuery } from "@tanstack/react-query";
import { queryFailure } from "@/chat/data/query-failure";
import { HomeBody } from "@/components/chat/home/home-body";
import { HomeHeader } from "@/components/chat/home/home-header";
import { HomeScreen } from "@/components/chat/home/home-screen";
import { ListEmpty } from "@/components/chat/home/list-empty";
import { owedItems } from "@/components/chat/owed/owed-cache";
import { PLACEHOLDER_OWED } from "@/components/chat/owed/owed-placeholders";
import { owedQuery } from "@/components/chat/owed/owed-queries";
import { OwedRow } from "@/components/chat/owed/owed-row";
import { owedKey, owedSections } from "@/components/chat/owed/owed-view";
import { useOwedActions } from "@/components/chat/owed/use-owed-actions";
import { useWorkspaceFeatures } from "@/workspace-features/use-workspace-features";

export function OwedScreen() {
  const { assistant } = useWorkspaceFeatures();
  const query = useInfiniteQuery({ ...owedQuery(), enabled: assistant });
  const actions = useOwedActions();
  const loading = query.data === undefined;
  const items = loading ? PLACEHOLDER_OWED : owedItems(query.data);
  return (
    <HomeScreen data-design="owed">
      <HomeHeader icon={ArrowBendUpLeftIcon} title="Owed">
        {loading || items.length === 0 ? null : (
          <span className="text-ink-subtle text-label tabular-nums">
            {items.length}
          </span>
        )}
      </HomeHeader>
      <HomeBody
        empty={
          <ListEmpty
            description="New asks show up here as they arrive."
            glyph={ArrowBendUpLeftIcon}
            title="Nothing owed"
          />
        }
        failure={queryFailure(query)}
        isEmpty={items.length === 0}
        loading={loading}
      >
        <List density="comfortable">
          {owedSections(items).map((section) => (
            <List.Group
              key={section.group}
              label={
                <span className="flex gap-1.5">
                  {section.label}
                  <span className="text-ink-subtle tabular-nums">
                    {section.items.length}
                  </span>
                </span>
              }
            >
              {section.items.map((item) => (
                <OwedRow actions={actions} item={item} key={owedKey(item)} />
              ))}
            </List.Group>
          ))}
        </List>
        {query.hasNextPage ? (
          <button
            className={buttonVariants({
              className: "mx-auto mt-3",
              size: "compact-sm",
              variant: "hairline",
            })}
            disabled={query.isFetchingNextPage}
            onClick={() => query.fetchNextPage()}
            type="button"
          >
            Show more
          </button>
        ) : null}
      </HomeBody>
    </HomeScreen>
  );
}
