import { buttonVariants } from "@avazal/ui/lib/styles/buttons/button-variants";
import { Link } from "@tanstack/react-router";
import { LandingFrame } from "@/components/landing/landing-frame";

export function RouteNotFound() {
  return (
    <LandingFrame
      body="The link may be old, or the page has moved."
      title="This page doesn't exist."
    >
      <Link className={buttonVariants({ size: "xl" })} to="/">
        Back to Avazal
      </Link>
    </LandingFrame>
  );
}
