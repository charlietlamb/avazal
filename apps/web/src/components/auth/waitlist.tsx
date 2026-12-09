import { useRouter } from "@tanstack/react-router";
import { useEffect } from "react";
import { RequestAccessPanel } from "@/components/auth/request-access/request-access-panel";
import { LandingShell } from "@/components/landing/landing-shell";
import { useTrackSignUp } from "@/lib/analytics/use-track-sign-up";
import { WebsiteAnalytics } from "@/lib/analytics/website-analytics";
import { signOut, useSessionUser } from "@/lib/auth/auth-session-actions";
import { checkBrowserAccess } from "@/lib/auth/get-session";
import { desktop } from "@/lib/desktop/desktop";

export function Waitlist() {
  const router = useRouter();
  const user = useSessionUser();
  useTrackSignUp();
  useEffect(() => {
    const recheck = () => {
      if (desktop !== null) {
        router.invalidate().catch(() => undefined);
        return;
      }
      checkBrowserAccess().then((response) => {
        if (response?.status === 204) {
          window.location.reload();
        }
      });
    };
    window.addEventListener("focus", recheck);
    return () => window.removeEventListener("focus", recheck);
  }, [router]);
  return (
    <LandingShell>
      <section className="flex flex-1 flex-col items-center justify-center gap-4 py-16">
        <RequestAccessPanel email={user?.email ?? ""} />
        <p className="flex items-center gap-1.5 text-ink-faint text-label">
          {user ? <span>Signed in as {user.email}</span> : null}
          <button
            className="font-medium text-ink-muted transition-colors hover:text-ink"
            onClick={() =>
              signOut().catch((error: unknown) =>
                console.error("Sign out failed", error)
              )
            }
            type="button"
          >
            Sign out
          </button>
        </p>
      </section>
      <WebsiteAnalytics replay={false} />
    </LandingShell>
  );
}
