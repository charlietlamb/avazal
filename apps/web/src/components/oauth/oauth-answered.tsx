import { buttonVariants } from "@avazal/ui/lib/styles/buttons/button-variants";
import { cn } from "@avazal/ui/lib/utils";
import { OAuthFrame } from "@/components/oauth/oauth-frame";
import { OAuthMarks } from "@/components/oauth/oauth-marks";
import type { OAuthApp } from "@/oauth/oauth-api";
import { appName } from "@/oauth/oauth-request";
import type { OAuthAnswer } from "@/oauth/use-oauth-consent";

const TITLE = {
  allowed: (name: string) => `${name} is connected`,
  denied: (name: string) => `${name} wasn't connected`,
} as const;

export function OAuthAnswered({
  answer,
  app,
  redirectHost,
}: {
  readonly answer: OAuthAnswer;
  readonly app: OAuthApp | undefined;
  readonly redirectHost: string | null;
}) {
  return (
    <OAuthFrame
      body={
        redirectHost === null ? undefined : `Returning you to ${redirectHost}`
      }
      mark={<OAuthMarks app={app} />}
      title={TITLE[answer.outcome](appName(app))}
    >
      <a
        className={cn(
          buttonVariants({ size: "lg", variant: "line" }),
          "mt-7 self-center"
        )}
        href={answer.url}
      >
        Continue
      </a>
    </OAuthFrame>
  );
}
