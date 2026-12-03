import { localDateTime } from "@avazal/schema/time/zoned-time";
import { Calendar } from "@avazal/ui/components/calendar";
import { DialogFooter } from "@avazal/ui/components/dialog-frame/dialog-footer";
import { DialogFrame } from "@avazal/ui/components/dialog-frame/dialog-frame";
import {
  calendarDay,
  useSendTimeForm,
} from "@/mail/sending/schedule/use-send-time-form";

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
  const submit = () => {
    form.handleSubmit().catch(() => undefined);
  };
  return (
    <DialogFrame
      className="sm:max-w-76"
      initialFocus={() => document.getElementById("time")}
      onClose={onClose}
      open={open}
      width="confirm"
    >
      <DialogFrame.Header>
        <DialogFrame.Heading>
          <DialogFrame.Title>Pick a time</DialogFrame.Title>
          <DialogFrame.Description>
            Times are in {timeZone.replaceAll("_", " ")}.
          </DialogFrame.Description>
        </DialogFrame.Heading>
        <DialogFrame.Close />
      </DialogFrame.Header>
      <form
        className="contents"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          submit();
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
          {(field) => (
            <field.TextField label="Time" size="default" type="time" />
          )}
        </form.AppField>
        <form.Subscribe selector={(state) => state.errors}>
          {(errors) =>
            errors.length > 0 ? (
              <DialogFrame.Failure
                reason={errors.join(" ")}
                title="That time doesn't work"
              />
            ) : null
          }
        </form.Subscribe>
        <button aria-label="Schedule send" className="hidden" type="submit" />
        <DialogFooter
          label="Schedule send"
          onCancel={onClose}
          onConfirm={submit}
        />
      </form>
    </DialogFrame>
  );
}
