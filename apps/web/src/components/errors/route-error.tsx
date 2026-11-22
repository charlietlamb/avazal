import { buttonVariants } from "@avazal/ui/lib/styles/buttons/button-variants";
import { type ErrorComponentProps, useRouter } from "@tanstack/react-router";
import { LandingFrame } from "@/components/landing/landing-frame";
import { toAppError } from "@/errors/app-error";
import { errorToast } from "@/errors/error-copy";

export function RouteError({ error, reset }: ErrorComponentProps) {
  const router = useRouter();
  const shown = errorToast(toAppError(error));
  const retry = async () => {
    await router.invalidate();
    reset();
  };
  const detail =
    import.meta.env.DEV && error instanceof Error
      ? error.message
      : shown.details && `Reference ${shown.details}`;
  return (
    <LandingFrame body={shown.description} title={shown.title}>
      <div className="flex flex-wrap items-center gap-3">
        <button
          className={buttonVariants({ size: "xl" })}
          onClick={retry}
          type="button"
        >
          Try again
        </button>
        <a
          className={buttonVariants({ variant: "glass", size: "xl" })}
          href="/"
        >
          Back to home
        </a>
      </div>
      {detail ? (
        <p className="max-w-120 text-pretty break-words text-label text-muted-foreground">
          {detail}
        </p>
      ) : null}
    </LandingFrame>
  );
}
