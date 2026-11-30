import { ViewableUnavailable } from "@/viewables/viewable-unavailable";

export function SharedUnavailable() {
  return (
    <ViewableUnavailable title="This link isn’t available">
      It was turned off, or it never existed.
    </ViewableUnavailable>
  );
}
