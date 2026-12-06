import { Button } from "@/ledger/components/controls/button";
import { Icon } from "@/ledger/components/icon/icon";
import { SourceIcon } from "@/ledger/components/source-icon/source-icon";
import { connectProviders } from "@/ledger/features/onboarding/connect-providers";
import { EnterButton } from "@/ledger/features/onboarding/enter-button";
import { PickTile } from "@/ledger/features/onboarding/pick-tile";
import { type Provider, SOON } from "@/ledger/features/onboarding/providers";
import {
  FOOTER_GHOST,
  StepFooter,
} from "@/ledger/features/onboarding/step-footer";
import { StepTitle } from "@/ledger/features/onboarding/step-title";
import { SOURCE_KIND_LABEL } from "@/ledger/features/sources/source-kind-label";
import { useToggleSet } from "@/ledger/lib/use-toggle-set";

export function PickStep({
  providers,
  onLater,
}: {
  readonly providers: readonly Provider[];
  readonly onLater: () => void;
}) {
  const { set, toggle } = useToggleSet(providers);
  const picked = providers.filter((kind) => set.has(kind));
  return (
    <>
      <StepTitle>Pick your sources</StepTitle>
      <div className="flex flex-col gap-3 px-8 pb-7">
        <div className="flex gap-3">
          {providers.map((kind) => (
            <PickTile
              aria-label={SOURCE_KIND_LABEL[kind]}
              className="h-24 w-42.5 items-center justify-center"
              key={kind}
              onClick={() => toggle(kind)}
              picked={set.has(kind)}
            >
              <SourceIcon kind={kind} size={28} />
            </PickTile>
          ))}
        </div>
        <div className="flex gap-3">
          {SOON.map(({ name, glyph }) => (
            <div
              aria-label={`${name} soon`}
              className="flex h-24 w-42.5 items-center justify-center rounded-panel ring-1 ring-border-subtle ring-inset"
              key={name}
              role="img"
            >
              <Icon className="opacity-30" glyph={glyph} size={26} />
            </div>
          ))}
        </div>
      </div>
      <StepFooter
        actions={
          <>
            <Button className={FOOTER_GHOST} onClick={onLater} variant="ghost">
              Later
            </Button>
            <EnterButton
              disabled={picked.length === 0}
              onClick={() => connectProviders(picked)}
            >
              Connect {picked.length}
            </EnterButton>
          </>
        }
      >
        <span className="font-medium text-ink">{picked.length} picked</span>
      </StepFooter>
    </>
  );
}
