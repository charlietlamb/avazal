import { EnterButton } from "@/ledger/features/onboarding/enter-button";
import { StepFooter } from "@/ledger/features/onboarding/step-footer";
import { StepTitle } from "@/ledger/features/onboarding/step-title";

export function AskStep({ onClose }: { readonly onClose: () => void }) {
  return (
    <>
      <StepTitle>Ask an admin to connect your sources</StepTitle>
      <StepFooter
        actions={<EnterButton onClick={onClose}>Got it</EnterButton>}
      />
    </>
  );
}
