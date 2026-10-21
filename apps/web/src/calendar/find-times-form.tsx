import type { CalendarWindow } from "@/calendar/calendar-layout";
import { FoundTimes } from "@/calendar/found-times";
import { useFindTimes } from "@/calendar/use-find-times";

export function FindTimesForm({ window }: { readonly window: CalendarWindow }) {
  const { form, isPast, options, suggestion } = useFindTimes(window);
  return (
    <div className="flex w-[320px] flex-col gap-3 p-3" data-find-times>
      <div className="flex flex-col gap-0.5">
        <p className="font-semibold text-[13px] text-ink leading-5">
          Find free times
        </p>
        <p className="text-pretty text-ink-muted text-xs leading-4">
          Open slots in this range, inside your working hours.
        </p>
      </div>
      <form
        className="flex flex-col gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          form.handleSubmit();
        }}
      >
        <form.AppField name="durationMinutes">
          {(field) => <field.SelectField label="Length" options={options} />}
        </form.AppField>
        <form.AppField name="attendees">
          {(field) => (
            <field.TextField
              autoComplete="off"
              label="With (optional)"
              placeholder="ana@example.com"
              type="text"
            />
          )}
        </form.AppField>
        <form.AppForm>
          <form.SubmitButton
            disabled={isPast}
            label={isPast ? "This range is in the past" : "Find times"}
            loadingLabel="Finding…"
            shortcut={false}
          />
        </form.AppForm>
      </form>
      {suggestion.isError ? (
        <p className="text-destructive text-xs leading-4" role="alert">
          Couldn't check your calendar. Try again.
        </p>
      ) : null}
      {suggestion.data === undefined ? null : (
        <FoundTimes suggestion={suggestion.data} timeZone={window.timeZone} />
      )}
    </div>
  );
}
