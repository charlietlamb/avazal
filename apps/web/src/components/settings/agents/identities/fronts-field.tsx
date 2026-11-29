import type { Connection } from "@avazal/schema/agents/connections/connection";
import type { Fronts } from "@avazal/schema/agents/identity";
import { HARNESS_INFO } from "@avazal/schema/agents/runs/catalog";
import type { HarnessId } from "@avazal/schema/agents/runs/harness";
import { CONNECTABLE } from "@avazal/schema/agents/runs/routes";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { CheckIcon, KeyIcon } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { isUsable } from "@/agents/agent-labels";
import { credentialsQuery } from "@/agents/agents-queries";
import { AgentMark } from "@/components/agents/agent-mark";
import { LabelledRow } from "@/components/settings/agents/identities/labelled-row";
import { PickerOption } from "@/components/settings/agents/identities/picker-option";
import { PickerTrigger } from "@/components/settings/agents/identities/picker-trigger";
import {
  accountOf,
  frontsSummary,
  sameFronts,
} from "@/settings/agents/identity-view";
import type { IdentityForm } from "@/settings/agents/use-agent-identities";
import { agentIdentitiesQuery } from "@/settings/api/settings-queries";

const KEYS: Fronts = { _tag: "Keys" };

const harnessOf = (fronts: Fronts, connections: readonly Connection[]) => {
  if (fronts._tag === "Harness") {
    return fronts.harness;
  }
  return fronts._tag === "Connection"
    ? connections.find(({ id }) => id === fronts.connectionId)?.harness
    : undefined;
};

export function FrontsField({
  form,
  identityId,
}: {
  readonly form: IdentityForm;
  readonly identityId: string | undefined;
}) {
  const connections = (useQuery(credentialsQuery()).data ?? []).filter(
    isUsable
  );
  const identities = useQuery(agentIdentitiesQuery).data ?? [];
  const frontedBy = (fronts: Fronts) =>
    identities.find(
      (other) => other.id !== identityId && sameFronts(other.fronts, fronts)
    );
  return (
    <form.Field name="fronts">
      {(field) => {
        const value = field.state.value;
        const picked = harnessOf(value, connections);
        const summary = frontsSummary(value, connections);
        const option = (
          fronts: Fronts,
          label: string,
          hint?: string,
          icon?: ReactNode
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
              selected={sameFronts(value, fronts)}
            />
          );
        };
        const harnessRow = (harness: HarnessId) => {
          const name = HARNESS_INFO[harness].name;
          const mark = <AgentMark harness={harness} />;
          const own = connections.filter((item) => item.harness === harness);
          if (own.length === 0) {
            return option({ _tag: "Harness", harness }, name, undefined, mark);
          }
          return (
            <DropdownMenuSub key={harness}>
              <DropdownMenuSubTrigger>
                {mark}
                <span className="flex-1 truncate">{name}</span>
                {picked === harness ? (
                  <CheckIcon aria-hidden="true" weight="bold" />
                ) : null}
              </DropdownMenuSubTrigger>
              <DropdownMenuSubContent className="w-56">
                {option({ _tag: "Harness", harness }, "Any connection")}
                <DropdownMenuSeparator />
                {own.map((connection) =>
                  option(
                    { _tag: "Connection", connectionId: connection.id },
                    accountOf(connection)
                  )
                )}
              </DropdownMenuSubContent>
            </DropdownMenuSub>
          );
        };
        return (
          <LabelledRow label="Fronts">
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <PickerTrigger
                    aria-label="Fronts"
                    hint={summary.hint}
                    icon={
                      picked === undefined ? (
                        <KeyIcon aria-hidden="true" />
                      ) : (
                        <AgentMark harness={picked} />
                      )
                    }
                    label={summary.label}
                  />
                }
              />
              <DropdownMenuContent className="w-64">
                {option(
                  KEYS,
                  "Any key",
                  "Scripts, bots, the desktop app",
                  <KeyIcon aria-hidden="true" />
                )}
                <DropdownMenuSeparator />
                <DropdownMenuGroup>
                  <DropdownMenuLabel>Coding agent</DropdownMenuLabel>
                  {CONNECTABLE.map(harnessRow)}
                </DropdownMenuGroup>
              </DropdownMenuContent>
            </DropdownMenu>
          </LabelledRow>
        );
      }}
    </form.Field>
  );
}
