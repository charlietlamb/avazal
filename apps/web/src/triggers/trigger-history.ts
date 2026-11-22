import type { RunView } from "@avazal/schema/agents/runs/run";
import type { Member } from "@avazal/schema/chat/chat";
import type { Filter } from "@avazal/schema/filters/filter";
import { type RowKeys, shownBy } from "@/triggers/trigger-list";

export type HistoryTab = "week" | "all";

export const HISTORY_TABS: readonly {
  readonly id: HistoryTab;
  readonly label: string;
}[] = [
  { id: "week", label: "This week" },
  { id: "all", label: "All" },
];

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

export interface HistoryView {
  readonly filters: readonly Filter[];
  readonly search: string;
  readonly tab: HistoryTab;
}

export const isHistoryTab = (id: string): id is HistoryTab =>
  HISTORY_TABS.some((tab) => tab.id === id);

const inTab = (tab: HistoryTab, now: Date) => (run: RunView) =>
  tab === "all" || now.getTime() - run.createdAt.getTime() < WEEK_MS;

export const triggerRuns = (runs: readonly RunView[]) =>
  runs
    .filter((run) => run.triggerId !== undefined)
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());

export const historyCounts = (runs: readonly RunView[], now: Date) =>
  new Map(
    HISTORY_TABS.map((tab) => [tab.id, runs.filter(inTab(tab.id, now)).length])
  );

export const historyRows = (
  runs: readonly RunView[],
  view: HistoryView,
  now: Date,
  keysOf: RowKeys<RunView>
) => {
  const matches = shownBy(view, (run: RunView) => run.title, keysOf);
  return runs.filter((run) => inTab(view.tab, now)(run) && matches(run));
};

export const historyFor = (triggerId: string | undefined): HistoryView =>
  triggerId === undefined
    ? { filters: [], search: "", tab: "week" }
    : {
        filters: [
          { fieldId: "trigger", op: { _tag: "Is", values: [triggerId] } },
        ],
        search: "",
        tab: "all",
      };

export interface Sender {
  readonly id: string;
  readonly image: string | null;
  readonly name: string;
}

export const senderOf = (
  memberId: string | null,
  people: readonly Member[]
): Sender | null => {
  const person = people.find(({ externalId }) => externalId === memberId);
  return person === undefined
    ? null
    : {
        id: person.externalId,
        image: person.avatarUrl,
        name: person.displayName || person.name,
      };
};

export const authorOf = (
  { source }: RunView,
  people: readonly Member[]
): Sender | null => {
  if (source._tag !== "ChatThread" || source.author === undefined) {
    return null;
  }
  const { author } = source;
  if (author._tag === "App") {
    return { id: author.appId, image: author.iconUrl, name: author.name };
  }
  return author._tag === "Member" ? senderOf(author.memberId, people) : null;
};
