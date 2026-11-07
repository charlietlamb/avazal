import type { Attendee } from "@avazal/schema/calendar/calendar";

interface EventPeople {
  readonly attendees: readonly Attendee[];
  readonly organizer: string | null;
}

export const otherPeople = ({ attendees, organizer }: EventPeople) => {
  const mine = new Set(
    attendees.filter(({ self }) => self).map(({ email }) => email)
  );
  const others = attendees
    .filter(({ self }) => !self)
    .map(({ email }) => email);
  return [
    ...new Set(
      organizer === null || mine.has(organizer)
        ? others
        : [organizer, ...others]
    ),
  ];
};
