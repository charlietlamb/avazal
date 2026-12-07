import { SourceIcon } from "@/ledger/components/source-icon/source-icon";
import type { Provider } from "@/ledger/features/onboarding/providers";

export function CountdownRing({
  kind,
  seconds,
}: {
  readonly kind: Provider;
  readonly seconds: number;
}) {
  return (
    <div className="relative flex size-18 shrink-0 items-center justify-center">
      <div className="flex size-14 items-center justify-center rounded-full bg-selected">
        <SourceIcon kind={kind} size={kind === "linear" ? 22 : 24} />
      </div>
      <svg
        aria-hidden="true"
        className="absolute inset-0 -rotate-90"
        fill="none"
        height={72}
        strokeWidth={2}
        viewBox="0 0 72 72"
        width={72}
      >
        <circle className="stroke-chip" cx={36} cy={36} r={34} />
        <circle
          className="stroke-ink"
          cx={36}
          cy={36}
          pathLength={1}
          r={34}
          strokeDasharray="1 1"
          strokeLinecap="round"
        >
          {seconds > 0 ? (
            <animate
              attributeName="stroke-dashoffset"
              dur={`${seconds}s`}
              fill="freeze"
              from="0"
              to="-1"
            />
          ) : null}
        </circle>
      </svg>
    </div>
  );
}
