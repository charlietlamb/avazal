import { EmptyState } from "@avazal/ui/components/empty-state";
import { List } from "@avazal/ui/components/list";
import { SearchField } from "@avazal/ui/components/search-field";
import { Toolbar, ToolbarSpacer } from "@avazal/ui/components/toolbar";
import { useState } from "react";
import { queryFailure } from "@/chat/query-failure";
import { SearchIcon } from "@/components/chat/chat-icons";
import { CreateGroupButton } from "@/components/chat/directory/create-group-button";
import { PLACEHOLDER_GROUPS } from "@/components/chat/directory/directory-placeholders";
import {
  filterGroups,
  GROUP_SORT_OPTIONS,
  type GroupSort,
} from "@/components/chat/directory/group-filters";
import { GroupRow } from "@/components/chat/directory/group-row";
import { useUsergroups } from "@/components/chat/directory/use-directory-data";
import { HomeBody } from "@/components/chat/home/home-body";
import { SortMenu } from "@/components/chat/home/sort-menu";
import { TogglePill } from "@/components/chat/home/toggle-pill";

export function GroupsTab() {
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<GroupSort>("az");
  const [excludeDeactivated, setExcludeDeactivated] = useState(true);
  const result = useUsergroups();
  const loaded = result.data?.usergroups ?? null;
  const shown = filterGroups(loaded ?? PLACEHOLDER_GROUPS, query, sort).filter(
    (group) => !(excludeDeactivated && group.disabled)
  );
  const hidden =
    query === "" &&
    excludeDeactivated &&
    (loaded?.length ?? 0) > 0 &&
    shown.length === 0;
  let emptyTitle = query === "" ? "No user groups yet" : "No groups match";
  let emptyDescription =
    query === ""
      ? "User groups made in your workspace show up here."
      : "Try another name.";
  if (hidden) {
    emptyTitle = "No active user groups";
    emptyDescription =
      "Turn off Exclude deactivated to view and enable a group.";
  }
  return (
    <>
      <Toolbar>
        <SearchField className="w-85">
          <SearchField.Icon render={<SearchIcon />} />
          <SearchField.Input
            onValue={setQuery}
            placeholder="Search by team name, project or department"
            value={query}
          />
        </SearchField>
        <TogglePill
          label="Exclude deactivated"
          on={excludeDeactivated}
          onChange={setExcludeDeactivated}
        />
        <ToolbarSpacer />
        <SortMenu
          onChange={setSort}
          options={GROUP_SORT_OPTIONS}
          value={sort}
        />
        <span className="ml-2 flex">
          <CreateGroupButton />
        </span>
      </Toolbar>
      <HomeBody
        className="px-3 pt-0 pb-6"
        empty={
          <EmptyState variant="list">
            <EmptyState.Content>
              <EmptyState.Title>{emptyTitle}</EmptyState.Title>
              <EmptyState.Description>
                {emptyDescription}
              </EmptyState.Description>
            </EmptyState.Content>
          </EmptyState>
        }
        failure={queryFailure(result)}
        isEmpty={shown.length === 0}
        loading={loaded === null}
      >
        <List>
          {shown.map((group) => (
            <GroupRow
              group={group}
              key={group.externalId}
              members={result.data?.members ?? []}
            />
          ))}
        </List>
      </HomeBody>
    </>
  );
}
