import type {
  ReportRoute,
  TriggerScope,
  TriggerWhen,
} from "@avazal/schema/ambient/triggers/trigger";
import { cn } from "@avazal/ui/lib/utils";
import { agentName } from "@/components/triggers/pills/agent-icon";
import { ruleParts } from "@/triggers/rule-sentence";
import type { ShownAgent } from "@/triggers/shown-agent";
import { useTriggerFields } from "@/triggers/use-trigger-meta";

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
  readonly when: TriggerWhen;
}) {
  const { byId, names } = useTriggerFields(scope);
  const parts = ruleParts({
    agent: agentName(agent),
    fields: byId,
    names,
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
