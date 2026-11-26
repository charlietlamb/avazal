import type { ExternalId } from "@avazal/schema/chat/ids";
import { SearchField } from "@avazal/ui/components/search-field/search-field";
import { Toolbar, ToolbarSpacer } from "@avazal/ui/components/toolbar";
import { UserIcon } from "@phosphor-icons/react";
import { useState } from "react";
import { queryFailure } from "@/chat/data/query-failure";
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
} from "@/chat/directory/people-filters";
import { usePeople, useUsergroups } from "@/chat/directory/use-directory-data";
import { SearchIcon } from "@/components/chat/chat-icons";
import { PLACEHOLDER_PEOPLE } from "@/components/chat/directory/directory-placeholders";
import { PersonCard } from "@/components/chat/directory/people/person-card";
import { FilterPill } from "@/components/chat/home/filter-pill";
import { HomeBody } from "@/components/chat/home/home-body";
import { ListEmpty } from "@/components/chat/home/list-empty";
import { SortMenu } from "@/components/chat/home/sort-menu";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { zoneCity } from "@/components/chat/status/status-time";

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
      <Toolbar className="pb-1.5">
        <SearchField>
          <SearchField.Icon render={<SearchIcon />} />
          <SearchField.Input
            onValue={setQuery}
            placeholder={
              external ? "Search external people" : "Search for people"
            }
            value={query}
          />
        </SearchField>
        <FilterPill
          label="Title"
          on={filter.title !== null}
          onChange={(title) => patch({ title })}
          options={optionsOf("Title", titleOptions(scoped))}
          value={filter.title}
        />
        <FilterPill
          label="Timezone"
          on={filter.timeZone !== null}
          onChange={(timeZone) => patch({ timeZone })}
          options={optionsOf("Timezone", timeZoneOptions(scoped), zoneCity)}
          value={filter.timeZone}
        />
        <FilterPill
          label="Account type"
          on={filter.account !== NO_PEOPLE_FILTER.account}
          onChange={(account) => patch({ account })}
          options={ACCOUNT_OPTIONS.map((option) => ({
            ...option,
            label: `Account type: ${option.label}`,
          }))}
          value={filter.account}
        />
        <FilterPill<ExternalId | null>
          label="User group"
          on={filter.groupId !== null}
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
        <ToolbarSpacer />
        <SortMenu
          onChange={(sort) => patch({ sort })}
          options={PEOPLE_SORT_OPTIONS}
          value={filter.sort}
        />
      </Toolbar>
      <HomeBody
        className="px-0 pt-0"
        empty={
          <ListEmpty
            description="Try another name or clear a filter."
            glyph={UserIcon}
            title="No one matches"
            tone="missing"
          />
        }
        failure={queryFailure(people)}
        isEmpty={shown.length === 0}
        loading={loaded === null}
      >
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
      </HomeBody>
    </>
  );
}
