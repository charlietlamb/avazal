import type { ExternalId } from "@avazal/schema/chat-ids";
import { SkeletonScope } from "@avazal/ui/components/ui/skeleton-scope";
import { useState } from "react";
import { useChatDirectory } from "@/components/chat/chat-context";
import { PLACEHOLDER_PEOPLE } from "@/components/chat/directory/directory-placeholders";
import { DirectoryToolbar } from "@/components/chat/directory/directory-toolbar";
import { FilterPill, SortMenu } from "@/components/chat/directory/filter-pill";
import {
  ACCOUNT_OPTIONS,
  externalOrg,
  filterPeople,
  isExternal,
  NO_PEOPLE_FILTER,
  PEOPLE_SORT_OPTIONS,
  type PeopleFilter,
  timeZoneOptions,
  titleOptions,
} from "@/components/chat/directory/people-filters";
import { PersonCard } from "@/components/chat/directory/person-card";
import {
  usePeople,
  useUsergroups,
} from "@/components/chat/directory/use-directory-data";
import { zoneCity } from "@/components/chat/status/status-time";
import { PaneMessage } from "@/components/layout/pane-message";

const optionsOf = (
  label: string,
  values: readonly string[],
  name: (value: string) => string = (value) => value
) => [
  { value: null, label },
  ...values.map((value) => ({ value, label: name(value) })),
];

export function PeopleTab({ external }: { readonly external: boolean }) {
  const { me, orgs } = useChatDirectory();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<PeopleFilter>(NO_PEOPLE_FILTER);
  const people = usePeople(query);
  const groups = useUsergroups().data?.usergroups ?? [];
  const loaded = people.data ?? null;
  const scoped = (loaded ?? PLACEHOLDER_PEOPLE).filter(
    (member) => !external || loaded === null || isExternal(member, orgs)
  );
  const shown = filterPeople(scoped, filter, groups);
  const patch = (next: Partial<PeopleFilter>) =>
    setFilter((current) => ({ ...current, ...next }));
  return (
    <>
      <DirectoryToolbar
        onSearch={setQuery}
        placeholder={external ? "Search external people" : "Search for people"}
        query={query}
        sort={
          <SortMenu
            onChange={(sort) => patch({ sort })}
            options={PEOPLE_SORT_OPTIONS}
            value={filter.sort}
          />
        }
        tight
      >
        <FilterPill
          label="Title"
          onChange={(title) => patch({ title })}
          options={optionsOf("Title", titleOptions(scoped))}
          value={filter.title}
        />
        <FilterPill
          label="Timezone"
          onChange={(timeZone) => patch({ timeZone })}
          options={optionsOf("Timezone", timeZoneOptions(scoped), zoneCity)}
          value={filter.timeZone}
        />
        <FilterPill
          label="Account type"
          onChange={(account) => patch({ account })}
          options={ACCOUNT_OPTIONS.map((option) => ({
            ...option,
            label: `Account type: ${option.label}`,
          }))}
          value={filter.account}
        />
        <FilterPill<ExternalId | null>
          label="User group"
          onChange={(groupId) => patch({ groupId })}
          options={[
            { value: null, label: "User group" },
            ...groups.map((group) => ({
              value: group.externalId,
              label: group.name,
            })),
          ]}
          value={filter.groupId}
        />
      </DirectoryToolbar>
      <div className="min-h-0 flex-1 overflow-y-auto [scrollbar-gutter:stable]">
        {loaded !== null && shown.length === 0 ? (
          <div className="flex justify-center pt-12">
            <PaneMessage
              description="Try another name or clear a filter."
              title="No one matches"
            />
          </div>
        ) : (
          <SkeletonScope loading={loaded === null}>
            <div className="flex flex-wrap gap-x-4 gap-y-5 px-6 py-3.5">
              {shown.map((member) => (
                <PersonCard
                  key={member.externalId}
                  member={member}
                  org={externalOrg(member, orgs)}
                  self={member.externalId === me}
                />
              ))}
            </div>
          </SkeletonScope>
        )}
      </div>
    </>
  );
}
