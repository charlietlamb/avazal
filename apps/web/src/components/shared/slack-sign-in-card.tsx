import { buttonVariants } from "@avazal/ui/lib/styles/buttons/button-variants";
import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";
import { ProviderMark } from "@/components/chat/sources/provider-mark";
import { LandingMark } from "@/components/landing/landing-mark";
import { SharedCardFrame } from "@/components/shared/shared-card-frame";
import { continueWithSlack } from "@/components/shared/shared-session";

export function SlackSignInCard({
  body,
  footer,
  title,
}: {
  readonly body: string;
  readonly footer?: ReactNode;
  readonly title: string;
}) {
  return (
    <SharedCardFrame
      actions={
        <button
          className={cn(
            buttonVariants({ variant: "default" }),
            "h-9 w-full justify-center"
          )}
          onClick={continueWithSlack}
          type="button"
        >
          <ProviderMark className="size-3.5" provider="slack" />
          Continue with Slack
        </button>
      }
      body={body}
      footer={footer}
      mark={<LandingMark className="size-7" />}
      note="Avazal only asks Slack who you are."
      title={title}
    />
  );
}
