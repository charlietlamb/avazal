import type { Task } from "@avazal/schema/tasks/tasks";
import type { KeyboardEvent } from "react";
import { TODO_SCROLLER } from "@/components/tasks/messages/use-message-jump";
import type { BoardLane } from "@/tasks/views/board-lanes";

const CARD = '[data-design="board-card"]';

type Step = (
  lanes: readonly BoardLane[],
  lane: number,
  index: number
) => Task | undefined;

export const focusCard = (scope: ParentNode, itemId: string) =>
  scope
    .querySelector<HTMLElement>(`${CARD}[data-row="${CSS.escape(itemId)}"]`)
    ?.focus();

const within =
  (by: number): Step =>
  (lanes, lane, index) =>
    lanes[lane]?.tasks[index + by];

const across =
  (by: number): Step =>
  (lanes, lane, index) => {
    const beside = (
      by > 0 ? lanes.slice(lane + 1) : lanes.slice(0, lane).toReversed()
    ).find((entry) => entry.tasks.length > 0);
    return beside?.tasks[Math.min(index, beside.tasks.length - 1)];
  };

const STEPS: Readonly<Record<string, Step>> = {
  ArrowUp: within(-1),
  ArrowDown: within(1),
  ArrowLeft: across(-1),
  ArrowRight: across(1),
};

export const boardKeys =
  (lanes: readonly BoardLane[]) => (event: KeyboardEvent<HTMLElement>) => {
    const step = STEPS[event.key];
    const card =
      event.target instanceof HTMLElement ? event.target.closest(CARD) : null;
    const itemId = card instanceof HTMLElement ? card.dataset.row : undefined;
    const lane = lanes.findIndex((entry) =>
      entry.tasks.some((task) => task.id === itemId)
    );
    if (step === undefined || lane < 0 || event.altKey || event.metaKey) {
      return;
    }
    const index =
      lanes[lane]?.tasks.findIndex((task) => task.id === itemId) ?? -1;
    const target = step(lanes, lane, index);
    event.preventDefault();
    event.stopPropagation();
    if (target !== undefined) {
      focusCard(
        event.currentTarget.closest(`[data-design="${TODO_SCROLLER}"]`) ??
          document,
        target.id
      );
    }
  };
