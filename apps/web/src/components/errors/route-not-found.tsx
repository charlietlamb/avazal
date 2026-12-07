import { buttonVariants } from "@avazal/ui/lib/styles/buttons/button-variants";
import { Link } from "@tanstack/react-router";
import { StatusPage } from "@/components/errors/status-page";

export function RouteNotFound() {
  return (
    <StatusPage
      description="The link is broken or the page has moved."
      title="Page not found"
    >
      <Link className={buttonVariants()} to="/">
        Back home
      </Link>
    </StatusPage>
  );
}
