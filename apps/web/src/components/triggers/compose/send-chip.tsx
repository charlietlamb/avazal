import { watchingUpdates } from "@avazal/schema/ambient/triggers/trigger";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@avazal/ui/components/overlays/popover";
import { ShareFatIcon } from "@phosphor-icons/react";
import { ComposeChip } from "@/components/triggers/compose/compose-chip";
import { PinnedNote } from "@/components/triggers/compose/pinned-note";
import { RoutesField } from "@/components/triggers/editor/routes-field";
import { routesLabel, whenOf } from "@/triggers/trigger-compose";
import type { TriggerCompose } from "@/triggers/use-trigger-compose";

export function SendChip({ compose }: { readonly compose: TriggerCompose }) {
  const { actions, meta, state } = compose;
  const { values } = state;
  const { channels, lists, names } = meta.fields;
  const label = routesLabel(values.routes, names);
  const pinned = state.pinned.routes !== undefined;
  return (
    <Popover>
      <PopoverTrigger
        render={
          <ComposeChip
            aria-label="Send to"
            empty={label === null}
            icon={<ShareFatIcon />}
            pinned={pinned}
          >
            {label ?? "Send to?"}
          </ComposeChip>
        }
      />
      <PopoverContent
        align="start"
        className="flex w-96 flex-col"
        data-design="send-popover"
      >
        <div className="p-3">
          <RoutesField
            channels={channels}
            kind={values.kind}
            lists={lists}
            names={names}
            onChange={(routes) => {
              actions.pin("routes", routes);
              const conditions = watchingUpdates(values.conditions, routes);
              if (conditions !== values.conditions) {
                actions.pin("when", { ...whenOf(values), conditions });
              }
            }}
            routes={values.routes}
          />
        </div>
        {pinned ? <PinnedNote onUnpin={() => actions.unpin("routes")} /> : null}
      </PopoverContent>
    </Popover>
  );
}
