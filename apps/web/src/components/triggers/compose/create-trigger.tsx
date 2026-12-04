import { useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { ComposeExamples } from "@/components/triggers/compose/compose-examples";
import { TriggerComposer } from "@/components/triggers/compose/trigger-composer";
import { useTriggerCompose } from "@/triggers/use-trigger-compose";

export function CreateTrigger({
  examples,
  linked,
}: {
  readonly examples: boolean;
  readonly linked: string | undefined;
}) {
  const compose = useTriggerCompose({ id: null, linked, values: null });
  const navigate = useNavigate();
  useEffect(() => {
    if (linked !== undefined) {
      navigate({
        replace: true,
        search: {},
        to: "/w/settings/triggers",
      });
    }
  }, [linked, navigate]);
  return (
    <>
      <TriggerComposer compose={compose} />
      {examples ? (
        <ComposeExamples
          channels={compose.meta.fields.channels}
          onPick={compose.actions.pick}
        />
      ) : null}
    </>
  );
}
