import type { ReactionSignal } from "@avazal/schema/assistant/home";
import { Tabs } from "@avazal/ui/components/tabs/tabs";

const ACTORS: readonly { as: ReactionSignal["as"]; label: string }[] = [
  { as: "user", label: "You" },
  { as: "bot", label: "Avazal" },
];

export function ReactsAsToggle({
  label,
  onChange,
  value,
}: {
  readonly label: string;
  readonly onChange: (as: ReactionSignal["as"]) => void;
  readonly value: ReactionSignal["as"];
}) {
  return (
    <Tabs aria-label={`${label} reacts as`} size="md" variant="segmented">
      {ACTORS.map((actor) => (
        <Tabs.Tab
          active={actor.as === value}
          key={actor.as}
          onClick={() => onChange(actor.as)}
        >
          {actor.label}
        </Tabs.Tab>
      ))}
    </Tabs>
  );
}
