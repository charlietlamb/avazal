import { getRouteApi } from "@tanstack/react-router";
import { Panel } from "@/ledger/components/panel/panel";
import { PeopleList } from "@/ledger/features/people/people-list";
import { PeopleToolbar } from "@/ledger/features/people/people-toolbar";

const route = getRouteApi("/_dashboard/people/");

export function PeoplePage() {
  const { q } = route.useSearch();
  return (
    <Panel>
      <Panel.Header>
        <Panel.Title>People</Panel.Title>
      </Panel.Header>
      <PeopleToolbar q={q} />
      <PeopleList q={q} />
    </Panel>
  );
}
