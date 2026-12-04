import { at, timelineProbe } from "./delivery";
import { pull, pullRequest } from "./github";
import { issue, linearIssue } from "./linear";
import type { Scenario } from "./scenario";

const repo = "orchid-labs/warehouse";
const exportsTicket = issue("WH-403", 403);
const staffingTicket = issue("WH-404", 404);
const exportPr = pull(repo, 212);
const staffingPr = pull(repo, 213);
const switchedPr = pull(repo, 214);
const exportGroup = [exportsTicket.subject, exportPr.subject];
const staffingGroup = [
  staffingTicket.subject,
  staffingPr.subject,
  switchedPr.subject,
];
const mergedGroup = [...exportGroup, ...staffingGroup];
const newExportGroup = [...exportGroup, switchedPr.subject];
const newStaffingGroup = [staffingTicket.subject, staffingPr.subject];
const personId = "per_warehouse_kit";
const githubUser = 73_041;
const linearUser = "20000000-0000-4000-8000-000000000041";
const timeline = {
  kind: "page",
  view: "timeline",
  groupBy: "work-item",
  personId,
} as const;

export const pagingCorrections: Scenario = {
  id: "h-paging-corrections",
  title: "A cursor preserves pre-merge work membership through a later split",
  members: [
    {
      personId,
      displayName: "Kit Sato",
      actorKeys: [`github:user:${githubUser}`, `linear:user:${linearUser}`],
      verifiedEmails: [],
    },
  ],
  steps: [
    linearIssue("export-ticket", exportsTicket, {
      occurredAt: at(24, "08:10"),
      userId: linearUser,
      title: "Add shift-hours to the weekly warehouse export",
      description:
        "Payroll needs the shift duration column in its weekly download.",
    }),
    linearIssue("staffing-ticket", staffingTicket, {
      occurredAt: at(24, "08:20"),
      userId: linearUser,
      title: "Remove inactive workers from staffing forecasts",
      description:
        "Do not count archived worker records when planning a shift.",
    }),
    pullRequest("staffing-pr", staffingPr, {
      occurredAt: at(24, "10:00"),
      user: githubUser,
      title: "Drop inactive staff from shift projections",
      body: `Fixes ${staffingTicket.url}. Skip archived workers in the forecast aggregator.`,
    }),
    pullRequest("shift-view-pr", switchedPr, {
      occurredAt: at(24, "10:20"),
      user: githubUser,
      title: "Add an hours view for shift leads",
      body: `Fixes ${staffingTicket.url}. Adds a break duration field for the weekly shift table.`,
    }),
    pullRequest("export-pr", exportPr, {
      occurredAt: at(24, "12:00"),
      user: githubUser,
      title: "Add scheduled hours to the weekly CSV",
      body: `Fixes ${exportsTicket.url}. Include scheduled hours for hourly staff.`,
    }),
    {
      kind: "checkpoint",
      id: "work-items-before-merge",
      expect: {
        workItems: [exportGroup, staffingGroup],
        chains: [
          {
            ref: exportsTicket.subject,
            subjects: exportGroup,
            excludeSubjects: staffingGroup,
          },
        ],
      },
    },
    {
      ...timeline,
      id: "original-work-page-one",
      limit: 1,
      expect: {
        subjects: [exportPr.subject],
        memberships: [exportGroup],
        hasMore: true,
      },
    },
    {
      kind: "correct-link",
      id: "shift-view-also-linked-to-export",
      action: "confirm",
      from: switchedPr.subject,
      to: exportsTicket.subject,
      rel: "fixes",
    },
    {
      kind: "checkpoint",
      id: "bridge-merges-work-items",
      expect: {
        workItems: [mergedGroup],
        chains: [{ ref: exportsTicket.subject, subjects: mergedGroup }],
      },
    },
    {
      ...timeline,
      id: "fresh-page-during-merge",
      limit: 1,
      expect: {
        subjects: [exportPr.subject],
        memberships: [mergedGroup],
        hasMore: false,
      },
    },
    {
      kind: "correct-link",
      id: "shift-view-detached-from-staffing",
      action: "reject",
      from: switchedPr.subject,
      to: staffingTicket.subject,
      rel: "fixes",
    },
    {
      kind: "checkpoint",
      id: "work-splits-with-shift-view-on-export",
      expect: {
        workItems: [newExportGroup, newStaffingGroup],
        chains: [
          {
            ref: exportsTicket.subject,
            subjects: newExportGroup,
            excludeSubjects: newStaffingGroup,
          },
        ],
        people: [{ query: "Kit Sato", personIds: [personId] }],
        searches: [
          {
            query: "archived workers",
            subjects: [staffingPr.subject],
            excludeSubjects: [switchedPr.subject],
          },
        ],
        links: [
          {
            from: switchedPr.subject,
            to: staffingTicket.subject,
            rel: "fixes",
            tier: "rejected",
          },
          {
            from: switchedPr.subject,
            to: exportsTicket.subject,
            rel: "fixes",
            tier: "confirmed",
          },
        ],
      },
    },
    {
      ...timeline,
      id: "original-work-page-two",
      after: "original-work-page-one",
      limit: 1,
      expect: {
        subjects: [switchedPr.subject],
        memberships: [staffingGroup],
        hasMore: false,
      },
    },
    {
      ...timeline,
      id: "fresh-page-after-split",
      limit: 2,
      expect: {
        subjects: [exportPr.subject, staffingPr.subject],
        memberships: [newExportGroup, newStaffingGroup],
        hasMore: false,
      },
    },
    timelineProbe("warehouse-person-activity-after-split", personId, [
      exportPr.subject,
      switchedPr.subject,
      staffingPr.subject,
      staffingTicket.subject,
      exportsTicket.subject,
    ]),
  ],
};
