import type { TriggerScope } from "@avazal/schema/ambient/triggers/trigger";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { GithubMenu } from "@/components/triggers/when/github-menu";
import { PickItem } from "@/components/triggers/when/pick-item";
import { ScheduleMenu } from "@/components/triggers/when/schedule-menu";
import { SlackMenu } from "@/components/triggers/when/slack-menu";
import { WhenChip } from "@/components/triggers/when/when-chip";
import {
  WhenContext,
  type WhenContextValue,
} from "@/components/triggers/when/when-context";
import { FitsGlyph } from "@/components/triggers/when/when-icons";
import { useWhenOptions } from "@/triggers/use-when-options";
import {
  type WhenValues,
  withoutSource,
  withSource,
} from "@/triggers/when-values";

export function WhenMenu({
  onChange,
  scope,
  when,
}: {
  readonly onChange: (when: WhenValues) => void;
  readonly scope: TriggerScope;
  readonly when: WhenValues;
}) {
  const options = useWhenOptions(scope);
  const context: WhenContextValue = {
    state: { when },
    actions: {
      fits: (fitsPrompt) => onChange({ ...when, fitsPrompt }),
      put: (source) => onChange(withSource(when, source)),
      remove: (tag) => onChange(withoutSource(when, tag)),
    },
    meta: { options, scope },
  };
  return (
    <WhenContext value={context}>
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger
          render={<WhenChip names={options.names} when={when} />}
        />
        <DropdownMenuContent className="w-60" data-design="when-menu">
          <SlackMenu />
          <GithubMenu />
          <ScheduleMenu />
          <DropdownMenuSeparator />
          <PickItem
            checked={when.fitsPrompt}
            icon={<FitsGlyph />}
            label="Only if it fits the prompt"
            onToggle={() => context.actions.fits(!when.fitsPrompt)}
          />
        </DropdownMenuContent>
      </DropdownMenu>
    </WhenContext>
  );
}
