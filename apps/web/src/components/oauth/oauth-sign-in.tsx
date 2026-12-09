import { buttonVariants } from "@avazal/ui/lib/styles/buttons/button-variants";
import { cn } from "@avazal/ui/lib/utils";
import { GoogleMark } from "@/components/brand/google-mark";
import { OAuthFrame } from "@/components/oauth/oauth-frame";
import { OAuthMarks } from "@/components/oauth/oauth-marks";
import type { OAuthApp } from "@/oauth/oauth-api";
import { appName } from "@/oauth/oauth-request";

const PROVIDER_BUTTON = cn(
  buttonVariants({ size: "lg", variant: "outline" }),
  "mt-8 w-full"
);

export function OAuthSignIn({
  app,
  redirectHost,
  signIn,
}: {
  readonly app: OAuthApp | undefined;
  readonly redirectHost: string | null;
  readonly signIn: () => void;
}) {
  return (
    <OAuthFrame
      host={redirectHost}
      mark={<OAuthMarks app={app} />}
      title={`Sign in to connect ${appName(app)}`}
    >
      <button className={PROVIDER_BUTTON} onClick={signIn} type="button">
        <GoogleMark />
        Continue with Google
      </button>
    </OAuthFrame>
  );
}
