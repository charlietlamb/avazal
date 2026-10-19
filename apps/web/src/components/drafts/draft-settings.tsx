import { DraftsToggle } from "@/components/drafts/drafts-toggle";
import { InstructionsForm } from "@/components/drafts/instructions-form";
import type {
  DraftSettingsActions,
  DraftSettingsState,
} from "@/drafts/draft-settings-state";

export function DraftSettings({
  actions,
  state,
}: {
  readonly actions: DraftSettingsActions;
  readonly state: DraftSettingsState;
}) {
  return (
    <section className="flex flex-col gap-8">
      <header className="flex flex-col gap-2">
        <h1 className="font-light text-3xl tracking-tight">Drafts</h1>
        <p className="max-w-xl text-[13px] text-ink-muted leading-5">
          Avazal can write a reply for each email that needs one, in your voice.
          Gaps mark anything only you know, like a date or a price.
        </p>
      </header>
      {state.status === "loading" ? (
        <div className="h-72 max-w-2xl rounded-xl bg-panel shadow-panel" />
      ) : null}
      {state.status === "error" ? (
        <p className="text-[13px] text-ink-faint leading-[18px]">
          Couldn't load your draft settings.{" "}
          <button
            className="text-ink-secondary underline-offset-2 hover:underline"
            onClick={actions.retry}
            type="button"
          >
            Try again
          </button>
        </p>
      ) : null}
      {state.status === "ready" ? (
        <div className="flex max-w-2xl flex-col rounded-xl bg-panel shadow-panel">
          <DraftsToggle settings={state.settings} update={actions.update} />
          <InstructionsForm settings={state.settings} update={actions.update} />
        </div>
      ) : null}
    </section>
  );
}
