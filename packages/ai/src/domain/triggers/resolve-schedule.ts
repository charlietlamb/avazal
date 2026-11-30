import type { DescribedWhen } from "@avazal/schema/ambient/triggers/describe";
import type { TriggerWhen } from "@avazal/schema/ambient/triggers/trigger";
import { Either } from "effect";
import type { Directory } from "./directory";
import { clarify, pickChannel, type Resolution } from "./pick-named";

type ScheduleWords = Extract<DescribedWhen, { readonly kind: "schedule" }>;

const DAY_CHOICES = ["Every day", "Every weekday", "Mondays", "Fridays"];

export const scheduleWhen = (
  { days = [], at, reads = [] }: ScheduleWords,
  { channels }: Directory
): Resolution<TriggerWhen> => {
  const [first, ...rest] = days;
  if (first === undefined) {
    return Either.left(clarify("Which days should it run?", DAY_CHOICES));
  }
  if (at === undefined) {
    return Either.left(clarify("What time should it run?"));
  }
  return Either.map(
    Either.all(
      reads.map((word) =>
        Either.map(pickChannel(channels, word), ({ id }) => id)
      )
    ),
    (conversations): TriggerWhen => ({
      _tag: "Schedule",
      days: [first, ...rest],
      at,
      reads: conversations,
    })
  );
};
