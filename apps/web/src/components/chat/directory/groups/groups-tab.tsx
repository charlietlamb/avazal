import { List } from "@avazal/ui/components/list/list";
import { SearchField } from "@avazal/ui/components/search-field/search-field";
import { Toolbar, ToolbarSpacer } from "@avazal/ui/components/toolbar";
import { UsersThreeIcon } from "@phosphor-icons/react";
import { useState } from "react";
import { queryFailure } from "@/chat/data/query-failure";
import {
  filterGroups,
  GROUP_SORT_OPTIONS,
  type GroupSort,
} from "@/chat/directory/group-filters";
import { useUsergroups } from "@/chat/directory/use-directory-data";
import { SearchIcon } from "@/components/chat/chat-icons";
import { PLACEHOLDER_GROUPS } from "@/components/chat/directory/directory-placeholders";
import { CreateGroupButton } from "@/components/chat/directory/groups/create-group-button";
import { GroupRow } from "@/components/chat/directory/groups/group-row";
import { HomeBody } from "@/components/chat/home/home-body";
import { ListEmpty } from "@/components/chat/home/list-empty";
import { SortMenu } from "@/components/chat/home/sort-menu";
import { TogglePill } from "@/components/chat/home/toggle-pill";

const emptyCopy = (query: string, hidden: boolean) => {
  if (hidden) {
    return {
      tone: "missing" as const,
      title: "No active user groups",
      description: "Turn off Exclude deactivated to view and enable a group.",
    };
  }
  return query === ""
    ? {
        tone: "empty" as const,
        title: "No user groups yet",
        description: "User groups made in your workspace show up here.",
      }
    : {
        tone: "missing" as const,
        title: "No groups match",
        description: "Try another name.",
      };
};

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
  const empty = emptyCopy(query, hidden);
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
          <ListEmpty
            description={empty.description}
            glyph={UsersThreeIcon}
            title={empty.title}
            tone={empty.tone}
          />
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
