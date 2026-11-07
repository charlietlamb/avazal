import { desktopOpenUrl } from "@avazal/schema/desktop/bridge";
import { buttonVariants } from "@avazal/ui/lib/styles/buttons/button-variants";
import { useEffect } from "react";
import { AuthFrame } from "@/components/auth/auth-frame";
import { openApp } from "@/components/desktop/handoff-client";
import { desktopScheme } from "@/lib/desktop/desktop-scheme";

export function DesktopReturn({
  next,
  error,
}: {
  readonly next?: string;
  readonly error?: string;
}) {
  const target = desktopOpenUrl(next ?? "/", desktopScheme);
  useEffect(() => {
    if (!(error || next)) {
      openApp();
    }
  }, [error, next]);
  return (
    <AuthFrame
      body={
        error
          ? "Something went wrong. Return to Avazal and try again."
          : "You can close this tab once Avazal opens."
      }
      title={error ? "Sign-in did not finish" : "Opening Avazal"}
    >
      <a
        className={buttonVariants({ variant: "outline", size: "lg" })}
        href={target}
      >
        Open Avazal
      </a>
    </AuthFrame>
  );
}
