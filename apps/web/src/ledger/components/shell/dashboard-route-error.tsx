import { type ErrorComponentProps, useRouter } from "@tanstack/react-router";
import { toAppError } from "@/errors/app-error";
import { shouldRetryQuery } from "@/errors/error-policy";
import { Button } from "@/ledger/components/controls/button";
import type { Glyph } from "@/ledger/components/icon/glyph";
import { PaneEmpty } from "@/ledger/components/pane-empty/pane-empty";
import { Panel } from "@/ledger/components/panel/panel";

export function DashboardRouteError({
  error,
  reset,
  glyph,
  noun,
  section,
}: ErrorComponentProps & {
  readonly glyph: Glyph;
  readonly noun: string;
  readonly section: string;
}) {
  const router = useRouter();
  const transient = shouldRetryQuery(0, toAppError(error));
  const retry = async () => {
    await router.invalidate();
    reset();
  };
  return (
    <Panel>
      <Panel.Header>
        <Panel.Title>{section}</Panel.Title>
      </Panel.Header>
      <PaneEmpty
        glyph={glyph}
        title={
          transient
            ? `Couldn’t load this ${noun}`
            : `This ${noun} isn’t available`
        }
      >
        {transient ? (
          <Button onClick={retry} variant="outline">
            Try again
          </Button>
        ) : null}
      </PaneEmpty>
    </Panel>
  );
}
