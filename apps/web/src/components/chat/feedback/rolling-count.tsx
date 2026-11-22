import { useState } from "react";

type Roll = "up" | "down" | null;

export function RollingCount({
  count,
  label = String,
}: {
  readonly count: number;
  readonly label?: (count: number) => string;
}) {
  const [shown, setShown] = useState<{ count: number; roll: Roll }>({
    count,
    roll: null,
  });
  if (shown.count !== count) {
    setShown({ count, roll: count > shown.count ? "up" : "down" });
  }
  return (
    <span className="inline-flex overflow-hidden tabular-nums">
      <span
        className="data-roll:animate-count-roll data-[roll=down]:[--roll-from:-70%] data-[roll=up]:[--roll-from:70%]"
        data-roll={shown.roll ?? undefined}
        key={count}
      >
        {label(count)}
      </span>
    </span>
  );
}
