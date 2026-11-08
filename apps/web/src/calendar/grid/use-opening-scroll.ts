import { useCallback, useState } from "react";
import { type OpeningPlace, openingTop } from "@/calendar/grid/opening-scroll";

export const useOpeningScroll = (place: OpeningPlace) => {
  const [opening] = useState(place);
  return useCallback(
    (element: HTMLDivElement | null) => {
      if (element !== null) {
        element.scrollTop = openingTop(opening, element.clientHeight);
      }
    },
    [opening]
  );
};
