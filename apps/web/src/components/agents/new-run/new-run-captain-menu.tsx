import type {
  Captain,
  CaptainStatus,
} from "@avazal/schema/agents/runs/harness";
import { SuggestionMenu } from "@avazal/ui/components/suggestion-menu/suggestion-menu";
import type { ComponentProps } from "react";
import { CaptainAvatar } from "@/components/agents/new-run/captain-avatar";
import { CheckIcon } from "@/components/chat/chat-icons";

const IGNORE = () => undefined;

const STATUS: Readonly<Record<CaptainStatus, string>> = {
  working: "Working",
  waiting: "Waiting",
  idle: "Idle",
  failed: "Failed",
};

const detailOf = (captain: Captain) =>
  captain.crew > 0 ? `${captain.crew} in crew` : STATUS[captain.status];

export function NewRunCaptainMenu({
  anchor,
  captains,
  chosen,
  onChoose,
  place,
}: {
  readonly anchor: ComponentProps<typeof SuggestionMenu.Positioner>["anchor"];
  readonly captains: readonly Captain[];
  readonly chosen: string | null;
  readonly onChoose: (captainId: string | null) => void;
  readonly place: string;
}) {
  const label = `Captains in ${place}`;
  return (
    <SuggestionMenu.Positioner anchor={anchor} className="w-60">
      <SuggestionMenu.List aria-label={label}>
        <SuggestionMenu.Label>{label}</SuggestionMenu.Label>
        <SuggestionMenu.Item
          highlighted={chosen === null}
          onChoose={() => onChoose(null)}
          onHighlight={IGNORE}
        >
          <SuggestionMenu.Lead>
            <span className="size-4 rounded-full ring-1 ring-line-strong ring-inset" />
          </SuggestionMenu.Lead>
          <SuggestionMenu.Name>No captain</SuggestionMenu.Name>
          <SuggestionMenu.Detail>Runs alone</SuggestionMenu.Detail>
        </SuggestionMenu.Item>
        {captains.map((captain) => (
          <SuggestionMenu.Item
            highlighted={captain.id === chosen}
            key={captain.id}
            onChoose={() => onChoose(captain.id)}
            onHighlight={IGNORE}
          >
            <SuggestionMenu.Lead>
              <CaptainAvatar captain={captain} />
            </SuggestionMenu.Lead>
            <SuggestionMenu.Name>{captain.name}</SuggestionMenu.Name>
            <SuggestionMenu.Detail>{detailOf(captain)}</SuggestionMenu.Detail>
            {captain.id === chosen ? (
              <CheckIcon className="size-3.5 shrink-0 text-ink" />
            ) : null}
          </SuggestionMenu.Item>
        ))}
      </SuggestionMenu.List>
    </SuggestionMenu.Positioner>
  );
}
