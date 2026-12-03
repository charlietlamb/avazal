import { LinkBreakIcon } from "@phosphor-icons/react";
import { MadeWithAvazal } from "@/viewables/shared/made-with-avazal";
import { ViewableUnavailable } from "@/viewables/viewable-unavailable";

export function SharedUnavailable() {
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <ViewableUnavailable
        icon={<LinkBreakIcon />}
        title="This link isn’t available"
      />
      <MadeWithAvazal className="self-center pb-8" />
    </div>
  );
}
