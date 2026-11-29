import type { TriggerDraft } from "@avazal/schema/ambient/triggers/trigger";
import { Logo } from "@avazal/ui/components/brand/logo";
import { Button } from "@avazal/ui/components/buttons/button";
import { zoneCity } from "@/components/chat/status/status-time";
import { ChipPill } from "@/components/pills/chip-pill";
import { AgentPill } from "@/components/triggers/pills/agent-pill";
import { ClauseWord } from "@/components/triggers/pills/clause-word";
import { TriggerSentence } from "@/components/triggers/pills/trigger-sentence";
import { SCOPE_LABEL } from "@/triggers/trigger-list";
import { routeKey, routeLabel } from "@/triggers/trigger-routes";
import type { DescribeBox } from "@/triggers/use-describe-box";
import { useTriggerFields, useTriggerMeta } from "@/triggers/use-trigger-meta";

const ARROW = "shrink-0 pl-0.5 text-ink-ghost text-label leading-4.5";

export function DescribedRule({
  box,
  draft,
}: {
  readonly box: DescribeBox;
  readonly draft: TriggerDraft;
}) {
  const { harnessOf, zoneOf } = useTriggerMeta();
  const zone = zoneOf(null);
  const { byId, names } = useTriggerFields(draft.scope);
  const { saveFailure, saving } = box.state;
  return (
    <>
      <div className="flex min-w-0 flex-wrap items-center gap-1.25">
        <span className="pr-1.5 font-medium text-ink text-label leading-4.5">
          {draft.name}
        </span>
        <TriggerSentence fields={byId} when={draft.when} />
        {draft.when._tag === "Schedule" && zone !== null ? (
          <ClauseWord>{zoneCity(zone)}</ClauseWord>
        ) : null}
        <span className={ARROW}>→</span>
        {draft.agent._tag === "Avazal" ? (
          <ChipPill lead={<Logo aria-hidden className="size-3 text-ink" />}>
            Avazal
          </ChipPill>
        ) : (
          <AgentPill harness={harnessOf(draft.agent)} />
        )}
        {(draft.routes ?? []).map((route) => (
          <ChipPill key={routeKey(route)}>{routeLabel(route, names)}</ChipPill>
        ))}
      </div>
      <p className="max-w-180 text-ink-muted text-label leading-5">
        {draft.prompt}
      </p>
      <div className="flex items-center gap-1 pt-0.5">
        <Button
          disabled={saving}
          onClick={() => box.actions.save(draft)}
          size="mail"
        >
          Save
        </Button>
        <Button
          onClick={() => box.actions.edit(draft)}
          size="mail"
          variant="line"
        >
          Edit
        </Button>
        <Button onClick={box.actions.cancel} size="mail" variant="quiet">
          Cancel
        </Button>
        <span className="flex-1" />
        <span
          className="text-ink-faint text-xs leading-4"
          role={saveFailure === null ? undefined : "alert"}
        >
          {saveFailure ?? `Saves to ${SCOPE_LABEL[draft.scope]}`}
        </span>
      </div>
    </>
  );
}
