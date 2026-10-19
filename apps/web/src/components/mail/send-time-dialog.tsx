import { localDateTime } from "@avazal/schema/zoned-time";
import { Button } from "@avazal/ui/components/button";
import { Calendar } from "@avazal/ui/components/calendar";
import { BaseDialog } from "@avazal/ui/components/dialog/base-dialog";
import { calendarDay, useSendTimeForm } from "@/mail/use-send-time-form";

export function SendTimeDialog({
  onClose,
  onPick,
  open,
  timeZone,
}: {
  readonly onClose: () => void;
  readonly onPick: (at: Date) => void;
  readonly open: boolean;
  readonly timeZone: string;
}) {
  const { firstDay, form, lastDay } = useSendTimeForm({ onPick, timeZone });
  return (
    <BaseDialog
      className="sm:max-w-[304px]"
      description={`Times are in ${timeZone.replaceAll("_", " ")}.`}
      onClose={onClose}
      open={open}
      title="Pick a time"
    >
      <form
        className="grid gap-4"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          form.handleSubmit();
        }}
      >
        <form.Field name="date">
          {(field) => (
            <Calendar
              disabled={{ before: firstDay, after: lastDay }}
              endMonth={lastDay}
              mode="single"
              onSelect={(day) =>
                day && field.handleChange(localDateTime(day, timeZone))
              }
              required
              selected={calendarDay(field.state.value, timeZone)}
              startMonth={firstDay}
              timeZone={timeZone}
            />
          )}
        </form.Field>
        <form.AppField name="time">
          {(field) => <field.TextField label="Time" type="time" />}
        </form.AppField>
        <form.Subscribe selector={(state) => state.errors}>
          {(errors) =>
            errors.length > 0 ? (
              <p className="text-destructive text-xs" role="alert">
                {errors.join(" ")}
              </p>
            ) : null
          }
        </form.Subscribe>
        <div className="flex justify-end gap-2">
          <Button onClick={onClose} size="mail" type="button" variant="quiet">
            Cancel
          </Button>
          <Button size="mail" type="submit" variant="brand">
            Schedule send
          </Button>
        </div>
      </form>
    </BaseDialog>
  );
}
