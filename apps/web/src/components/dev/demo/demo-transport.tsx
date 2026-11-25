import type { DemoState } from "@avazal/schema/dev/demo";
import { Button } from "@avazal/ui/components/buttons/button";
import { Kbd } from "@avazal/ui/components/kbd";
import {
  Select,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@avazal/ui/components/ui/select/select";
import { SelectContent } from "@avazal/ui/components/ui/select/select-content";
import { PlayIcon, StopIcon } from "@phosphor-icons/react";
import { useDemo } from "./demo-context";

const FREE_PLAY = "Free play: Next sends a fresh email";

const progress = (label: string | undefined, state: DemoState | undefined) =>
  [
    label,
    `step ${state?.position ?? 0} of ${state?.steps ?? 0}`,
    state?.playing === true ? "playing" : undefined,
  ]
    .filter(Boolean)
    .join(" · ");

export function DemoTransport() {
  const { scenarios, state, error, actions } = useDemo();
  const labels = Object.fromEntries(
    scenarios.map((scenario) => [scenario.name, scenario.label])
  );
  const playing = state?.playing === true;
  const scenario = state?.scenario ?? null;
  return (
    <section aria-label="Scenario" className="flex flex-col gap-2">
      <Button className="w-full" onClick={actions.next} variant="brand">
        Next message
        <Kbd variant="brand-tile">N</Kbd>
      </Button>
      <div className="flex items-center gap-1.5">
        <Select
          items={labels}
          onValueChange={(name) => name !== null && actions.pick(name)}
          value={scenario}
        >
          <SelectTrigger
            aria-label="Scenario"
            className="min-w-0 flex-1"
            size="sm"
          >
            <SelectValue placeholder="Pick a scenario" />
          </SelectTrigger>
          <SelectContent>
            {scenarios.map((option) => (
              <SelectItem key={option.name} value={option.name}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button
          aria-label={playing ? "Stop" : "Play"}
          disabled={scenario === null}
          onClick={actions.toggle}
          size="sm"
          variant="line"
        >
          {playing ? <StopIcon weight="fill" /> : <PlayIcon weight="fill" />}
          {playing ? "Stop" : "Play"}
          <Kbd>P</Kbd>
        </Button>
      </div>
      <p className="text-ink-faint text-xs tabular-nums">
        {scenario === null ? FREE_PLAY : progress(labels[scenario], state)}
      </p>
      {error === null ? null : (
        <p className="text-destructive text-xs">{error}</p>
      )}
    </section>
  );
}
