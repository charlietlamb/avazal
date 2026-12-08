import { useSuspenseQuery } from "@tanstack/react-query";
import { getRouteApi } from "@tanstack/react-router";
import { Panel } from "@/ledger/components/panel/panel";
import { PersonAvatar } from "@/ledger/components/person-avatar/person-avatar";
import { EventPaneContext } from "@/ledger/features/event/event-pane-context";
import { EventPaneLayout } from "@/ledger/features/event/event-pane-layout";
import { usePeekEvent } from "@/ledger/features/event/use-peek-event";
import { PersonAccounts } from "@/ledger/features/people/person-accounts";
import { PersonActivity } from "@/ledger/features/people/person-activity";
import { PersonChains } from "@/ledger/features/people/person-chains";
import { SamePersonPicker } from "@/ledger/features/people/same-person-picker";
import { usePerson } from "@/ledger/features/people/use-person";
import { usePersonActivity } from "@/ledger/features/people/use-person-activity";
import { usePersonPosition } from "@/ledger/features/people/use-person-position";
import { sessionOptions } from "@/ledger/queries/settings-queries";

const route = getRouteApi("/_dashboard/people/$personId");

export function PersonPage() {
  const person = usePerson(route.useParams().personId);
  const { data: viewer } = useSuspenseQuery(sessionOptions());
  const activity = usePersonActivity(person);
  const peek = usePeekEvent();
  const position = usePersonPosition(person.id);
  return (
    <EventPaneContext value={{ ...peek, events: activity.events }}>
      <Panel>
        <EventPaneLayout eventId={peek.openId}>
          <Panel.Header title={person.name}>
            <Panel.DetailActions position={position}>
              {viewer.role !== "member" && (
                <SamePersonPicker key={person.id} person={person} />
              )}
            </Panel.DetailActions>
          </Panel.Header>
          <Panel.Split>
            <Panel.Main>
              <div className="flex items-center gap-3.5">
                <PersonAvatar person={person} size={40} />
                <h2 className="wrap-anywhere min-w-0 font-semibold text-heading/7.5 text-ink tracking-[-0.02em] max-md:text-page/7">
                  {person.name}
                </h2>
              </div>
              <PersonActivity activity={activity} />
            </Panel.Main>
            {peek.openId ? null : (
              <Panel.Aside>
                <PersonAccounts person={person} />
                <PersonChains events={activity.events} />
              </Panel.Aside>
            )}
          </Panel.Split>
        </EventPaneLayout>
      </Panel>
    </EventPaneContext>
  );
}
