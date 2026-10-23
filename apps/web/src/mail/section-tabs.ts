import type { MailTarget } from "@/mail/mail-navigation";
import { type MailView, matchView, SCHEDULED_VIEW } from "@/mail/mail-view";
import type { Section } from "@/mail/thread-tabs";

export type MailSection = Exclude<Section, "calendar">;

export const sectionOf = (view: MailView | null): MailSection | null =>
  view === null
    ? null
    : matchView<MailSection | null>(view, {
        tab: () => null,
        label: () => null,
        folder: (folder) => folder,
        scheduled: () => "scheduled",
      });

export const sectionTarget = (section: MailSection): MailTarget =>
  section === "scheduled" ? SCHEDULED_VIEW : { folder: section };
