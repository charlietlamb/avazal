import type { TriggerScope } from "@avazal/schema/ambient/triggers/trigger";
import { cn } from "@avazal/ui/lib/utils";
import { agentName } from "@/components/triggers/pills/agent-icon";
import { ruleParts } from "@/triggers/rule-sentence";
import type { ShownAgent } from "@/triggers/shown-agent";
import type { ReportRoute, WhenSources } from "@/triggers/trigger-model";
import { useTriggerFields } from "@/triggers/use-trigger-meta";
import { useWhenOptions } from "@/triggers/use-when-options";

export function RuleSentence({
  agent,
  className,
  routes = [],
  scope,
  when,
}: {
  readonly agent: ShownAgent;
  readonly className?: string;
  readonly routes?: readonly ReportRoute[];
  readonly scope: TriggerScope;
  readonly when: WhenSources;
}) {
  const { byId, names } = useTriggerFields(scope);
  const { repository } = useWhenOptions(scope).names;
  const parts = ruleParts({
    agent: agentName(agent),
    fields: byId,
    names,
    repository,
    routes,
    when,
  });
  return (
    <span className={cn("text-ink-body", className)}>
      {parts.map((part, index) =>
        part.strong ? (
          <strong className="font-medium text-ink" key={index}>
            {part.text}
          </strong>
        ) : (
          part.text
        )
      )}
    </span>
  );
}
