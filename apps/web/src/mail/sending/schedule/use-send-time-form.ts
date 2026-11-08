import {
  addDays,
  type LocalDate,
  localDateTime,
  zonedInstant,
} from "@avazal/schema/time/zoned-time";
import { useAppForm } from "@avazal/ui/hooks/form/use-app-form";
import { customSendTime } from "@/mail/sending/schedule/custom-send-time";

const DEFAULT_TIME = "08:00";
const NOON = { hour: 12, minute: 0 };

export const calendarDay = (date: LocalDate, timeZone: string) =>
  zonedInstant({ ...date, ...NOON }, timeZone);

export function useSendTimeForm({
  onPick,
  timeZone,
}: {
  readonly onPick: (at: Date) => void;
  readonly timeZone: string;
}) {
  const today = localDateTime(new Date(), timeZone);
  const form = useAppForm({
    defaultValues: { date: addDays(today, 1), time: DEFAULT_TIME },
    validators: {
      onSubmit: ({ value }) => {
        const picked = customSendTime(
          value.date,
          value.time,
          new Date(),
          timeZone
        );
        return picked.kind === "invalid" ? picked.message : undefined;
      },
    },
    onSubmit: ({ value }) => {
      const picked = customSendTime(
        value.date,
        value.time,
        new Date(),
        timeZone
      );
      if (picked.kind === "ready") {
        onPick(picked.at);
      }
    },
  });
  return {
    form,
    firstDay: calendarDay(today, timeZone),
    lastDay: calendarDay(addDays(today, 365), timeZone),
  };
}
