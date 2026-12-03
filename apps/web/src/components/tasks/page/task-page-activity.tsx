import type { Task } from "@avazal/schema/tasks/tasks";
import { Tabs } from "@avazal/ui/components/tabs/tabs";
import { useState } from "react";
import {
  CommentList,
  itemTimeline,
} from "@/components/tasks/comments/comment-list";
import { TaskCommentComposer } from "@/components/tasks/comments/task-comment-composer";
import { TimelineMore } from "@/components/tasks/comments/task-comments-more";
import type { ItemComments } from "@/components/tasks/comments/use-item-comments";
import {
  type TaskActivity,
  useTaskActivity,
} from "@/components/tasks/comments/use-task-activity";
import { useTaskComments } from "@/components/tasks/comments/use-task-comments";
import { pageEvents } from "@/components/tasks/page/page-timeline";
import { TaskPageChanges } from "@/components/tasks/page/task-page-changes";
import { TaskPageTimeline } from "@/components/tasks/page/task-page-timeline";
import { PANE_NOTE } from "@/components/tasks/pane/pane-section";
import { useTasks } from "@/components/tasks/tasks-context";

const UNAVAILABLE = "Comments aren’t available for this item.";
const TABS = { activity: "Activity", changes: "Changes" } as const;

type PageTab = keyof typeof TABS;

const countsOf = (thread: ItemComments, activity: TaskActivity) => {
  const changes = activity.hasMore ? null : activity.changes.length;
  if (thread.comments === undefined || thread.hasMore || changes === null) {
    return { activity: null, changes };
  }
  const timeline = itemTimeline(thread, thread.comments.messages, activity);
  return { activity: pageEvents(timeline).length, changes };
};

function ActivityTab({
  activity,
  onDiff,
  painted,
  task,
  thread,
}: {
  readonly activity: TaskActivity;
  readonly onDiff: (id: string) => void;
  readonly painted: boolean;
  readonly task: Task;
  readonly thread: ItemComments;
}) {
  const { conversation, source } = useTasks("conversation", "source");
  if (source.capabilities.comments !== "native") {
    return <p className={`${PANE_NOTE} py-3`}>{UNAVAILABLE}</p>;
  }
  return (
    <>
      <TimelineMore
        activity={activity}
        className="-ml-2 flex pt-1"
        thread={thread}
      />
      <CommentList
        activity={activity}
        comments={thread}
        empty="No activity yet."
        painted={painted}
        rows={(timeline) => (
          <TaskPageTimeline onDiff={onDiff} timeline={timeline} />
        )}
        unavailableNote={UNAVAILABLE}
      />
      {painted ? (
        <div className="shrink-0 pt-3 pb-8" hidden={thread.unavailable}>
          <TaskCommentComposer
            className="px-0"
            conversation={conversation}
            disabled={thread.unavailable || !thread.canWrite}
            key={task.id}
            onPost={thread.post}
          />
        </div>
      ) : null}
    </>
  );
}

export function TaskPageActivity({
  painted,
  task,
}: {
  readonly painted: boolean;
  readonly task: Task;
}) {
  const activity = useTaskActivity(task);
  const thread = useTaskComments(task);
  const counts = countsOf(thread, activity);
  const [tab, setTab] = useState<PageTab>("activity");
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  const toggle = (id: string) =>
    setOpen((current) => {
      const next = new Set(current);
      if (!next.delete(id)) {
        next.add(id);
      }
      return next;
    });
  return (
    <section
      aria-label="Activity"
      className="flex flex-col gap-1"
      data-design="todo-page-activity"
    >
      <Tabs role="tablist" size="section" variant="underline">
        {(Object.keys(TABS) as PageTab[]).map((id) => (
          <Tabs.Tab
            active={tab === id}
            key={id}
            onClick={() => setTab(id)}
            role="tab"
          >
            {TABS[id]}
            {counts[id] ? <Tabs.Count>{counts[id]}</Tabs.Count> : null}
          </Tabs.Tab>
        ))}
      </Tabs>
      {tab === "changes" ? (
        <TaskPageChanges activity={activity} onToggle={toggle} open={open} />
      ) : (
        <ActivityTab
          activity={activity}
          onDiff={(id) => {
            setOpen((current) => new Set(current).add(id));
            setTab("changes");
          }}
          painted={painted}
          task={task}
          thread={thread}
        />
      )}
    </section>
  );
}
