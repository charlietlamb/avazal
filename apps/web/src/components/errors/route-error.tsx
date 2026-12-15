import { Button } from "@avazal/ui/components/buttons/button";
import { buttonVariants } from "@avazal/ui/lib/styles/buttons/button-variants";
import {
  type ErrorComponentProps,
  Link,
  useRouter,
} from "@tanstack/react-router";
import { RouteNotFound } from "@/components/errors/route-not-found";
import { StatusPage } from "@/components/errors/status-page";
import { toAppError } from "@/errors/app-error";
import { errorToast } from "@/errors/error-copy";

export function RouteError({ error, reset }: ErrorComponentProps) {
  const router = useRouter();
  const appError = toAppError(error);
  if (appError._tag === "NotFound") {
    return <RouteNotFound />;
  }
  const shown = errorToast(appError);
  const retry = async () => {
    await router.invalidate();
    reset();
  };
  const detail =
    import.meta.env.DEV && error instanceof Error
      ? error.message
      : shown.details && `Reference ${shown.details}`;
  return (
    <StatusPage description={shown.description} title={shown.title}>
      <div className="flex items-center gap-2">
        <Button onClick={retry}>Try again</Button>
        <Link className={buttonVariants({ variant: "line" })} to="/">
          Back home
        </Link>
      </div>
      {detail ? (
        <p className="max-w-80 text-pretty break-words text-ink-faint text-xs">
          {detail}
        </p>
      ) : null}
    </StatusPage>
  );
}
