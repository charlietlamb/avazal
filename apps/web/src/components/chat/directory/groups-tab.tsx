import { Toolbar, ToolbarSpacer } from "@avazal/ui/components/toolbar";
import { useState } from "react";
import { PLACEHOLDER_GROUPS } from "@/components/chat/directory/directory-placeholders";
import {
  filterGroups,
  GROUP_SORT_OPTIONS,
  type GroupSort,
} from "@/components/chat/directory/group-filters";
import { GroupRow } from "@/components/chat/directory/group-row";
import { useUsergroups } from "@/components/chat/directory/use-directory-data";
import { HomeBody } from "@/components/chat/home/home-body";
import { ListEmpty } from "@/components/chat/home/list-empty";
import { SearchField } from "@/components/chat/home/search-field";
import { SortMenu } from "@/components/chat/home/sort-menu";

export function GroupsTab() {
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<GroupSort>("az");
  const loaded = useUsergroups().data?.usergroups ?? null;
  const shown = filterGroups(loaded ?? PLACEHOLDER_GROUPS, query, sort);
  return (
    <>
      <Toolbar>
        <SearchField
          className="w-85"
          onValue={setQuery}
          placeholder="Search by team name, project or department"
          value={query}
        />
        <ToolbarSpacer />
        <SortMenu
          onChange={setSort}
          options={GROUP_SORT_OPTIONS}
          value={sort}
        />
      </Toolbar>
      <HomeBody
        className="px-3 pt-0 pb-6"
        empty={
          <ListEmpty
            description={
              query === ""
                ? "User groups made in your workspace show up here."
                : "Try another name."
            }
            title={query === "" ? "No user groups yet" : "No groups match"}
          />
        }
        isEmpty={shown.length === 0}
        loading={loaded === null}
      >
        <ul className="flex flex-col">
          {shown.map((group) => (
            <GroupRow group={group} key={group.externalId} />
          ))}
        </ul>
      </HomeBody>
    </>
  );
}
