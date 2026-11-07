import {
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { MEDIA_RATES, rateLabel } from "@avazal/ui/lib/media/media-rates";
import { CheckIcon } from "@phosphor-icons/react";

export function MediaRateItems({
  onRate,
  rate,
}: {
  readonly onRate: (rate: number) => void;
  readonly rate: number;
}) {
  return (
    <DropdownMenuGroup>
      <DropdownMenuLabel>Speed</DropdownMenuLabel>
      {MEDIA_RATES.map((option) => (
        <DropdownMenuItem key={option} onClick={() => onRate(option)}>
          <span className="flex-1 tabular-nums">{rateLabel(option)}</span>
          {option === rate ? (
            <CheckIcon aria-label="Current speed" className="size-3.5" />
          ) : null}
        </DropdownMenuItem>
      ))}
    </DropdownMenuGroup>
  );
}
