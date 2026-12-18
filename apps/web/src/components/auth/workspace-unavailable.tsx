import { Button } from "@avazal/ui/components/buttons/button";
import { useRouter } from "@tanstack/react-router";
import { StatusPage } from "@/components/errors/status-page";
import { SignedInAs } from "@/components/onboarding/signed-in-as";

export function WorkspaceUnavailable() {
  const router = useRouter();
  return (
    <StatusPage
      description="If you have a workspace invitation, open it to join."
      title="Your account has no workspace"
    >
      <Button onClick={() => router.invalidate()}>Try again</Button>
      <SignedInAs />
    </StatusPage>
  );
}
