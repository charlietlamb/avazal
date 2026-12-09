import { useSuspenseQuery } from "@tanstack/react-query";
import { getRouteApi } from "@tanstack/react-router";
import { Panel } from "@/ledger/components/panel/panel";
import { PeopleList } from "@/ledger/features/people/people-list";
import { PeopleToolbar } from "@/ledger/features/people/people-toolbar";
import { peopleOptions } from "@/ledger/queries/people-queries";

const route = getRouteApi("/_dashboard/people/");

export function PeoplePage() {
  const { q } = route.useSearch();
  const { data } = useSuspenseQuery(peopleOptions());
  return (
    <Panel>
      <Panel.Header>
        <Panel.Count>{data.items.length}</Panel.Count>
      </Panel.Header>
      <PeopleToolbar q={q} />
      <PeopleList q={q} />
    </Panel>
  );
}
