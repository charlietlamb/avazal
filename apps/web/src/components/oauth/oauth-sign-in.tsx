import { buttonVariants } from "@avazal/ui/lib/styles/buttons/button-variants";
import { cn } from "@avazal/ui/lib/utils";
import { GoogleMark } from "@/components/brand/google-mark";
import { ProviderMark } from "@/components/chat/sources/provider-mark";
import { OAuthMarks } from "@/components/oauth/oauth-marks";
import { SharedCardFrame } from "@/components/shared/shared-card-frame";
import { continueWithSlack } from "@/components/shared/shared-session";
import { startGoogleSignIn } from "@/errors/show-error-toast";
import type { OAuthApp } from "@/oauth/oauth-api";
import { appName } from "@/oauth/oauth-request";

const PROVIDER_BUTTON = cn(
  buttonVariants({ variant: "outline" }),
  "h-9 flex-1 justify-center"
);

export function OAuthSignIn({ app }: { readonly app: OAuthApp | undefined }) {
  const name = appName(app);
  return (
    <SharedCardFrame
      actions={
        <>
          <button
            className={PROVIDER_BUTTON}
            onClick={continueWithSlack}
            type="button"
          >
            <ProviderMark className="size-3.5" provider="slack" />
            Slack
          </button>
          <button
            className={PROVIDER_BUTTON}
            onClick={startGoogleSignIn}
            type="button"
          >
            <GoogleMark />
            Google
          </button>
        </>
      }
      backdrop={null}
      body={`${name} wants to connect to your Avazal workspace. Sign in, then choose what it can do.`}
      mark={<OAuthMarks app={app} />}
      note="You'll review the access before anything is shared."
      title={`Sign in to connect ${name}`}
    />
  );
}
