import { GoogleSignInButton } from "@/components/auth/google-sign-in-button";
import { OAuthFrame } from "@/components/oauth/oauth-frame";
import { OAuthMarks } from "@/components/oauth/oauth-marks";
import type { OAuthApp } from "@/oauth/oauth-api";
import { appName } from "@/oauth/oauth-request";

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
      <GoogleSignInButton
        className="mt-8 w-full"
        label="Continue with Google"
        onClick={signIn}
        size="lg"
        variant="outline"
      />
    </OAuthFrame>
  );
}
