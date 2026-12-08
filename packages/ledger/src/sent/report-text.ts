import { HOLD_REASONS } from "../inbox/push/push-plan";
import type { SentReport } from "./store/sent-report";

const HOLD_ORDER: readonly string[] = [...HOLD_REASONS, "not_sent", "unknown"];

const sum = <A>(rows: readonly A[], of: (row: A) => number) =>
  rows.reduce((total, row) => total + of(row), 0);

const percent = (part: number, whole: number) =>
  whole === 0 ? "–" : `${Math.round((100 * part) / whole)}%`;

const plural = (count: number, noun: string) =>
  `${count} ${noun}${count === 1 ? "" : "s"}`;

const counts = (rows: readonly { label: string; count: number }[]) =>
  rows.length === 0
    ? "none"
    : rows.map(({ label, count }) => `${label} ${count}`).join(" · ");

const block = ({ sends, holds, mutes }: SentReport, person: string) => {
  const sent = sends.filter((row) => row.person_id === person);
  const held = holds
    .filter((row) => row.person_id === person)
    .toSorted(
      (a, b) => HOLD_ORDER.indexOf(a.reason) - HOLD_ORDER.indexOf(b.reason)
    );
  const messages = sum(sent, (row) => row.messages);
  const muted = sum(
    mutes.filter((row) => row.person_id === person),
    (row) => row.threads
  );
  return [
    person,
    `  sent   ${counts(sent.map((row) => ({ label: row.reason, count: row.messages })))}`,
    `         ${plural(messages, "message")}, ${percent(
      sum(sent, (row) => row.linked),
      messages
    )} with source links, mean ${messages === 0 ? 0 : Math.round(sum(sent, (row) => row.chars * row.messages) / messages)} chars`,
    `  held   ${counts(held.map((row) => ({ label: row.reason, count: row.items })))}`,
    `  noise  ${plural(muted, "thread")} muted after a push`,
  ];
};

export const reportText = (report: SentReport, header: string) => {
  const people = [
    ...new Set(
      [...report.sends, ...report.holds, ...report.mutes].map(
        ({ person_id }) => person_id
      )
    ),
  ].sort();
  return people.length === 0
    ? `${header}\nNothing sent or held.`
    : [header, ...people.flatMap((person) => block(report, person))].join("\n");
};
