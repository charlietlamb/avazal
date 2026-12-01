import { LinkBreakIcon } from "@phosphor-icons/react";
import { MadeWithAvazal } from "@/viewables/shared/made-with-avazal";
import { ViewableUnavailable } from "@/viewables/viewable-unavailable";

export function SharedUnavailable() {
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <ViewableUnavailable
        icon={<LinkBreakIcon />}
        title="This link isn’t available"
      >
        It was reset or turned off, or it never existed. Ask whoever sent it for
        a new one.
      </ViewableUnavailable>
      <MadeWithAvazal className="self-center pb-8" />
    </div>
  );
}
