import { plural } from "@avazal/ui/lib/text/plural";
import { Fragment } from "react";

export function RecipientSummary({
  names,
  others,
}: {
  readonly names: readonly string[];
  readonly others: number;
}) {
  return (
    <p className="text-ink-faint text-xs leading-4" dir="auto">
      to{" "}
      {names.map((name, index) => (
        <Fragment key={name}>
          {index === 0 ? null : ", "}
          <span className="text-ink-muted">{name}</span>
        </Fragment>
      ))}{" "}
      and{" "}
      <span className="font-medium text-ink-body">
        {plural(others, "other")}
      </span>
    </p>
  );
}
