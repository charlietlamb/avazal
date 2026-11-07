import { Button } from "@avazal/ui/components/buttons/button";
import { Link } from "@tanstack/react-router";
import { ErrorState } from "@/components/errors/error-state";

export function RouteNotFound() {
  return (
    <ErrorState
      actions={
        <Button
          nativeButton={false}
          render={<Link to="/" />}
          size="mail"
          variant="line"
        >
          Go to inbox
        </Button>
      }
      description="The link may be old, or the page has moved."
      title="This page doesn't exist"
    />
  );
}
