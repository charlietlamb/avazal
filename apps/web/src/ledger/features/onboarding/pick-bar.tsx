import { Button } from "@/ledger/components/controls/button";
import { connectProviders } from "@/ledger/features/onboarding/connect-providers";
import { EnterButton } from "@/ledger/features/onboarding/enter-button";
import type { Provider } from "@/ledger/features/onboarding/providers";
import { FOOTER_GHOST } from "@/ledger/features/onboarding/step-footer";

export function PickBar({
  picked,
  onClear,
}: {
  readonly picked: readonly Provider[];
  readonly onClear: () => void;
}) {
  return (
    <div className="sticky bottom-7 mx-auto mt-auto flex w-fit items-center gap-4 rounded-panel bg-menu py-2 pr-2 pl-4 shadow-dialog">
      <span className="font-medium text-ink text-label">
        {picked.length} picked
      </span>
      <Button className={FOOTER_GHOST} onClick={onClear} variant="ghost">
        Clear
      </Button>
      <EnterButton onClick={() => connectProviders(picked)}>
        Connect {picked.length}
      </EnterButton>
    </div>
  );
}
