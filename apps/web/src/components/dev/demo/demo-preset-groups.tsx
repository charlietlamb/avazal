import { Button } from "@avazal/ui/components/buttons/button";
import { useDemo } from "./demo-context";

export function DemoPresetGroups() {
  const { groups, actions } = useDemo();
  return (
    <div className="flex flex-col gap-3">
      {groups.map((group) => (
        <section aria-label={group.label} key={group.label}>
          <h3 className="mb-1.5 text-ink-faint text-xs">{group.label}</h3>
          <div className="flex flex-wrap gap-1">
            {group.presets.map((preset) => (
              <Button
                key={preset.name}
                onClick={() => actions.fire(preset.name)}
                size="mail-sm"
                title={preset.name}
                variant="line"
              >
                {preset.label}
              </Button>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
