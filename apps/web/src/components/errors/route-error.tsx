import { Button } from "@avazal/ui/components/buttons/button";
import { type ErrorComponentProps, useRouter } from "@tanstack/react-router";
import { ErrorState } from "@/components/errors/error-state";
import { toAppError } from "@/errors/app-error";
import { errorToast } from "@/errors/error-copy";

export function RouteError({ error, reset }: ErrorComponentProps) {
  const router = useRouter();
  const shown = errorToast(toAppError(error));
  const retry = async () => {
    await router.invalidate();
    reset();
  };
  return (
    <ErrorState
      actions={
        <>
          <Button onClick={retry} size="mail" variant="brand">
            Try again
          </Button>
          <Button
            onClick={() => window.location.assign("/")}
            size="mail"
            variant="line"
          >
            Go to inbox
          </Button>
        </>
      }
      description={shown.description}
      detail={
        import.meta.env.DEV && error instanceof Error
          ? error.message
          : shown.details && `Reference ${shown.details}`
      }
      title={shown.title}
    />
  );
}
