import { buttonVariants } from "@avazal/ui/lib/styles/buttons/button-variants";
import { cn } from "@avazal/ui/lib/utils";
import { GoogleMark } from "@/components/brand/google-mark";
import { OAuthFrame } from "@/components/oauth/oauth-frame";
import { OAuthMarks } from "@/components/oauth/oauth-marks";
import type { OAuthApp } from "@/oauth/oauth-api";
import { appName } from "@/oauth/oauth-request";

const PROVIDER_BUTTON = cn(
  buttonVariants({ size: "lg", variant: "outline" }),
  "mt-7 justify-center"
);

export function OAuthSignIn({
  app,
  signIn,
}: {
  readonly app: OAuthApp | undefined;
  readonly signIn: () => void;
}) {
  const name = appName(app);
  return (
    <OAuthFrame
      body={`${name} wants to connect to your Avazal workspace. Sign in, then choose what it can do.`}
      mark={<OAuthMarks app={app} />}
      title={`Sign in to connect ${name}`}
    >
      <button className={PROVIDER_BUTTON} onClick={signIn} type="button">
        <GoogleMark />
        Continue with Google
      </button>
    </OAuthFrame>
  );
}
