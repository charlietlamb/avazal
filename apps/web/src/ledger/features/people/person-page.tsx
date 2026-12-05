import { useSuspenseQuery } from "@tanstack/react-query";
import { getRouteApi } from "@tanstack/react-router";
import { Panel } from "@/ledger/components/panel/panel";
import { PersonAvatar } from "@/ledger/components/person-avatar/person-avatar";
import { PersonAccounts } from "@/ledger/features/people/person-accounts";
import { PersonActivity } from "@/ledger/features/people/person-activity";
import { PersonHeader } from "@/ledger/features/people/person-header";
import { personOptions } from "@/ledger/queries/people-queries";

const route = getRouteApi("/_dashboard/people/$personId");

export function PersonPage() {
  const { personId } = route.useParams();
  const { data: person } = useSuspenseQuery(personOptions(personId));
  return (
    <Panel>
      <PersonHeader name={person.name} />
      <Panel.Split>
        <Panel.Main>
          <div className="flex items-center gap-3.5">
            <PersonAvatar person={person} size={40} />
            <h2 className="wrap-anywhere min-w-0 font-semibold text-heading/7.5 text-ink tracking-[-0.02em]">
              {person.name}
            </h2>
          </div>
          <PersonActivity personId={personId} />
        </Panel.Main>
        <PersonAccounts personId={personId} />
      </Panel.Split>
    </Panel>
  );
}
