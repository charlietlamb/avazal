import { SITE_ORIGIN } from "@avazal/schema/public/endpoints";
import { buttonVariants } from "@avazal/ui/lib/styles/buttons/button-variants";
import { createFileRoute, Link } from "@tanstack/react-router";
import { LandingFrame } from "@/components/landing/landing-frame";
import {
  PRICING_ACCESS_DETAILS,
  PRICING_DESCRIPTION,
} from "@/lib/site/public-site";

export const Route = createFileRoute("/pricing")({
  head: () => ({
    meta: [
      { title: "Pricing · Avazal" },
      { name: "description", content: PRICING_DESCRIPTION },
    ],
    links: [
      { rel: "canonical", href: `${SITE_ORIGIN}/pricing` },
      { rel: "alternate", type: "text/markdown", href: "/pricing.md" },
    ],
  }),
  component: Pricing,
});

function Pricing() {
  return (
    <LandingFrame body={PRICING_DESCRIPTION} title="Pricing and access">
      <p className="max-w-140 text-pretty text-body text-muted-foreground">
        {PRICING_ACCESS_DETAILS}
      </p>
      <Link className={buttonVariants({ size: "xl" })} to="/">
        Request access
      </Link>
    </LandingFrame>
  );
}
