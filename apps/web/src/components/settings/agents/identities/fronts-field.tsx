import type { Connection } from "@avazal/schema/agents/connections/connection";
import type { Fronts } from "@avazal/schema/agents/identity";
import { HARNESS_INFO } from "@avazal/schema/agents/runs/catalog";
import { CONNECTABLE } from "@avazal/schema/agents/runs/routes";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { KeyIcon } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { credentialLabel, isUsable } from "@/agents/agent-labels";
import { credentialsQuery } from "@/agents/agents-queries";
import { AgentMark } from "@/components/agents/agent-mark";
import { LabelledRow } from "@/components/settings/agents/identities/labelled-row";
import { PickerOption } from "@/components/settings/agents/identities/picker-option";
import { PickerTrigger } from "@/components/settings/agents/identities/picker-trigger";
import { frontsLabel, sameFronts } from "@/settings/agents/identity-view";
import type { IdentityForm } from "@/settings/agents/use-agent-identities";
import { agentIdentitiesQuery } from "@/settings/api/settings-queries";

const KEYS: Fronts = { _tag: "Keys" };

const KEY_ICON = <KeyIcon aria-hidden="true" />;

const iconOf = (fronts: Fronts, connections: readonly Connection[]) => {
  if (fronts._tag === "Keys") {
    return KEY_ICON;
  }
  const harness =
    fronts._tag === "Harness"
      ? fronts.harness
      : connections.find(({ id }) => id === fronts.connectionId)?.harness;
  return harness === undefined ? null : <AgentMark harness={harness} />;
};

export function FrontsField({
  form,
  identityId,
}: {
  readonly form: IdentityForm;
  readonly identityId: string | undefined;
}) {
  const connections = useQuery(credentialsQuery()).data ?? [];
  const identities = useQuery(agentIdentitiesQuery).data ?? [];
  const frontedBy = (fronts: Fronts) =>
    identities.find(
      (other) => other.id !== identityId && sameFronts(other.fronts, fronts)
    );
  return (
    <form.Field name="fronts">
      {(field) => {
        const option = (
          fronts: Fronts,
          label: string,
          hint: string | undefined,
          icon: ReactNode
        ) => {
          const taken = frontedBy(fronts);
          return (
            <PickerOption
              disabled={taken !== undefined}
              hint={
                taken === undefined ? hint : `Already fronted by ${taken.name}`
              }
              icon={icon}
              key={label}
              label={label}
              onSelect={() => field.handleChange(fronts)}
              selected={sameFronts(field.state.value, fronts)}
            />
          );
        };
        return (
          <LabelledRow label="Fronts">
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <PickerTrigger
                    aria-label="Fronts"
                    hint={
                      field.state.value._tag === "Keys"
                        ? "Anything holding its key"
                        : undefined
                    }
                    icon={iconOf(field.state.value, connections)}
                    label={frontsLabel(field.state.value, connections)}
                  />
                }
              />
              <DropdownMenuContent className="w-80">
                <DropdownMenuGroup>
                  <DropdownMenuLabel>Keys</DropdownMenuLabel>
                  {option(
                    KEYS,
                    "Anything holding its key",
                    "Scripts, bots, the desktop app",
                    KEY_ICON
                  )}
                </DropdownMenuGroup>
                {connections.some(isUsable) ? (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuGroup>
                      <DropdownMenuLabel>A connection</DropdownMenuLabel>
                      {connections
                        .filter(isUsable)
                        .map((connection) =>
                          option(
                            { _tag: "Connection", connectionId: connection.id },
                            credentialLabel(connection),
                            undefined,
                            <AgentMark harness={connection.harness} />
                          )
                        )}
                    </DropdownMenuGroup>
                  </>
                ) : null}
                <DropdownMenuSeparator />
                <DropdownMenuGroup>
                  <DropdownMenuLabel>Every run of a harness</DropdownMenuLabel>
                  {CONNECTABLE.map((harness) =>
                    option(
                      { _tag: "Harness", harness },
                      HARNESS_INFO[harness].name,
                      "On any of your connections",
                      <AgentMark harness={harness} />
                    )
                  )}
                </DropdownMenuGroup>
              </DropdownMenuContent>
            </DropdownMenu>
          </LabelledRow>
        );
      }}
    </form.Field>
  );
}
