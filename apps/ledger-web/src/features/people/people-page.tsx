import { getRouteApi } from "@tanstack/react-router";
import { Panel } from "@/components/panel/panel";
import { PeopleList } from "@/features/people/people-list";
import { PeopleToolbar } from "@/features/people/people-toolbar";

const route = getRouteApi("/_app/people/");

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
