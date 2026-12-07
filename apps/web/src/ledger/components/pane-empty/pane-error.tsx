import { useQueryErrorResetBoundary } from "@tanstack/react-query";
import { type ErrorComponentProps, useRouter } from "@tanstack/react-router";
import { isUnavailable } from "@/ledger/api/ledger-error";
import { Button } from "@/ledger/components/controls/button";
import type { Glyph } from "@/ledger/components/icon/glyph";
import { PaneEmpty } from "@/ledger/components/pane-empty/pane-empty";

export function PaneError({
  error,
  reset,
  glyph,
  noun,
}: Pick<ErrorComponentProps, "error" | "reset"> & {
  readonly glyph: Glyph;
  readonly noun: string;
}) {
  const router = useRouter();
  const queries = useQueryErrorResetBoundary();
  const missing = isUnavailable(error);
  const retry = async () => {
    queries.reset();
    await router.invalidate();
    reset();
  };
  return (
    <PaneEmpty
      glyph={glyph}
      title={
        missing ? `This ${noun} isn’t available` : `Couldn’t load this ${noun}`
      }
    >
      {missing ? null : (
        <Button onClick={retry} variant="outline">
          Try again
        </Button>
      )}
    </PaneEmpty>
  );
}
