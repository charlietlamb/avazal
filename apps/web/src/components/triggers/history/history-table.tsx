import { STATE_LABEL } from "@avazal/schema/agents/runs/describe";
import type { RunView } from "@avazal/schema/agents/runs/run";
import type { Member } from "@avazal/schema/chat/chat";
import { DataTable } from "@avazal/ui/components/tables/data-table";
import {
  CalendarBlankIcon,
  ChatTeardropIcon,
  CircleDashedIcon,
  LinkSimpleIcon,
  TextAlignLeftIcon,
} from "@phosphor-icons/react";
import { Link } from "@tanstack/react-router";
import { isMarked, RunStateMark } from "@/components/agents/run-state-mark";
import { ChipPill } from "@/components/pills/chip-pill";
import { MessageCell } from "@/components/triggers/message-cell";
import { ColumnHead } from "@/components/triggers/table/column-head";
import { agentColumn, LANE } from "@/components/triggers/table/trigger-columns";
import { personTime } from "@/mail/mail-time";
import { authorOf } from "@/triggers/trigger-history";

const TEXT = "truncate text-label leading-4.5";

export function HistoryTable({
  nameOf,
  now,
  people,
  rows,
}: {
  readonly nameOf: (triggerId: string) => string;
  readonly now: Date;
  readonly people: readonly Member[];
  readonly rows: readonly RunView[];
}) {
  return (
    <DataTable<RunView>
      body={
        rows.length === 0
          ? [
              {
                _tag: "Full",
                key: "empty",
                content: (
                  <span className="flex h-9 items-center pl-9.5 text-ink-muted text-label">
                    No trigger runs yet.
                  </span>
                ),
              },
            ]
          : [{ _tag: "Rows", key: "runs", rows }]
      }
      className="min-h-0 overflow-y-auto [scrollbar-width:none]"
      columns={[
        {
          id: "message",
          header: (
            <ColumnHead
              className="pr-3 pl-9.5"
              icon={ChatTeardropIcon}
              label="Message"
            />
          ),
          cell: (run) => (
            <MessageCell
              className="pl-9.5"
              sender={authorOf(run, people)}
              text={run.title}
            />
          ),
        },
        {
          id: "trigger",
          width: 160,
          header: <ColumnHead icon={TextAlignLeftIcon} label="Trigger" />,
          cell: (run) => (
            <span className={`${LANE} ${TEXT} text-ink-body`}>
              {nameOf(run.triggerId ?? "")}
            </span>
          ),
        },
        agentColumn((run) => run.harness),
        {
          id: "result",
          width: 130,
          header: <ColumnHead icon={LinkSimpleIcon} label="Result" />,
          cell: (run) => (
            <span className={LANE}>
              <ChipPill
                lead={
                  isMarked(run.state) ? (
                    <RunStateMark state={run.state} />
                  ) : null
                }
              >
                Run
              </ChipPill>
            </span>
          ),
        },
        {
          id: "status",
          width: 100,
          header: <ColumnHead icon={CircleDashedIcon} label="Status" />,
          cell: (run) => (
            <span className={`${LANE} ${TEXT} text-ink-body`}>
              {STATE_LABEL[run.state]}
            </span>
          ),
        },
        {
          id: "time",
          width: 96,
          header: <ColumnHead icon={CalendarBlankIcon} label="Time" />,
          cell: (run) => (
            <span className={`${LANE} ${TEXT} text-ink-faint`}>
              {personTime(run.createdAt, now)}
            </span>
          ),
        },
      ]}
      frameClassName="shrink min-h-0"
      frameDesign="trigger-history"
      label="Trigger runs"
      rowKey={(run) => run.id}
      rowOverlay={(run) => (
        <Link
          aria-label={`Open ${run.title}`}
          className="absolute inset-0 outline-none focus-visible:inset-ring focus-visible:inset-ring-ink-muted"
          search={{ run: run.id }}
          to="/agents"
        />
      )}
      rowProps={(run) => ({
        "data-design": "trigger-run",
        "data-state": run.state,
      })}
      variant="contained"
    />
  );
}
