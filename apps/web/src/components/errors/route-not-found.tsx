import { buttonVariants } from "@avazal/ui/lib/styles/buttons/button-variants";
import { Link } from "@tanstack/react-router";
import { LandingFrame } from "@/components/landing/landing-frame";
import { PRIVACY_EMAIL } from "@/components/legal/legal-meta";

export function RouteNotFound() {
  return (
    <LandingFrame
      body="The link may be broken, or the page may have moved."
      title="This page doesn't exist."
    >
      <div className="flex flex-wrap items-center gap-3">
        <Link className={buttonVariants({ size: "xl" })} to="/">
          Back to home
        </Link>
        <a
          className={buttonVariants({ variant: "glass", size: "xl" })}
          href={`mailto:${PRIVACY_EMAIL}`}
        >
          Contact support
        </a>
      </div>
    </LandingFrame>
  );
}
