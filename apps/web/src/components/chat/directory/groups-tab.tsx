import { SkeletonScope } from "@avazal/ui/components/ui/skeleton-scope";
import { useState } from "react";
import { PLACEHOLDER_GROUPS } from "@/components/chat/directory/directory-placeholders";
import { DirectoryToolbar } from "@/components/chat/directory/directory-toolbar";
import { SortMenu } from "@/components/chat/directory/filter-pill";
import {
  filterGroups,
  GROUP_SORT_OPTIONS,
  type GroupSort,
} from "@/components/chat/directory/group-filters";
import { GroupRow } from "@/components/chat/directory/group-row";
import { useUsergroups } from "@/components/chat/directory/use-directory-data";
import { PaneMessage } from "@/components/layout/pane-message";

export function GroupsTab() {
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<GroupSort>("az");
  const loaded = useUsergroups().data?.usergroups ?? null;
  const shown = filterGroups(loaded ?? PLACEHOLDER_GROUPS, query, sort);
  return (
    <>
      <DirectoryToolbar
        className="w-85"
        onSearch={setQuery}
        placeholder="Search by team name, project or department"
        query={query}
        sort={
          <SortMenu
            onChange={setSort}
            options={GROUP_SORT_OPTIONS}
            value={sort}
          />
        }
      />
      <div className="min-h-0 flex-1 overflow-y-auto pb-6 [scrollbar-gutter:stable]">
        {loaded !== null && shown.length === 0 ? (
          <div className="flex justify-center pt-12">
            <PaneMessage
              description={
                query === ""
                  ? "User groups made in your workspace show up here."
                  : "Try another name."
              }
              title={query === "" ? "No user groups yet" : "No groups match"}
            />
          </div>
        ) : (
          <SkeletonScope loading={loaded === null}>
            <ul className="flex flex-col px-3">
              {shown.map((group) => (
                <GroupRow group={group} key={group.externalId} />
              ))}
            </ul>
          </SkeletonScope>
        )}
      </div>
    </>
  );
}
