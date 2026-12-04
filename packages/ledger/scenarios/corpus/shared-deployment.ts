import { at, timelineProbe } from "./delivery";
import { deployment, pull, pullRequest } from "./github";
import { issue, linearIssue } from "./linear";
import type { Scenario } from "./scenario";

const repo = "orchid-labs/station";
const releaseSubject = `github:${repo}/deployments/704`;
const engineer = 53_131;
const personId = "per_station_asha";
const releaseTrigger = "station-release-recorded";
const changes = [
  {
    key: "STA-501",
    number: 501,
    pr: 211,
    what: "Clamp excessively long delivery windows",
    why: "Cap quote lifetimes at thirty days even when the driver gateway is down.",
  },
  {
    key: "STA-502",
    number: 502,
    pr: 212,
    what: "Translate the returns email into Dutch",
    why: "Fill localization gaps for the Benelux returns rollout.",
  },
  {
    key: "STA-503",
    number: 503,
    pr: 213,
    what: "Show the packing slip barcode in grayscale",
    why: "Thermal printers leave a dark box when the slip uses a green barcode.",
  },
  {
    key: "STA-504",
    number: 504,
    pr: 214,
    what: "Rotate inactive shipping webhook signing keys",
    why: "Retire obsolete keys after the merchant acknowledges the rotation.",
  },
  {
    key: "STA-505",
    number: 505,
    pr: 215,
    what: "Add a recycling note to the carton label",
    why: "The new compostable carton requires a different customer disposal note.",
  },
].map((change) => ({
  ...change,
  issue: issue(change.key, change.number),
  pull: pull(repo, change.pr),
}));
const workItems = [
  ["linear:STA-501", "github:orchid-labs/station/pull/211"],
  ["linear:STA-502", "github:orchid-labs/station/pull/212"],
  ["linear:STA-503", "github:orchid-labs/station/pull/213"],
  ["linear:STA-504", "github:orchid-labs/station/pull/214"],
  ["linear:STA-505", "github:orchid-labs/station/pull/215"],
];

export const sharedDeployment: Scenario = {
  id: "c-shared-deployment",
  title: "One deployment ships five pieces of work without merging them",
  members: [
    {
      personId,
      displayName: "Asha Moreno",
      actorKeys: [`github:user:${engineer}`],
      verifiedEmails: [],
    },
  ],
  triggers: [
    {
      id: releaseTrigger,
      eventType: "github.deployment.succeeded",
      subject: releaseSubject,
    },
  ],
  steps: [
    ...changes.flatMap((change, i) => {
      const prDetails = {
        title: change.what,
        body: `Fixes ${change.issue.url}. ${change.why}`,
      };
      return [
        linearIssue(`station-ticket-${change.number}`, change.issue, {
          occurredAt: at(6 + i, "08:00"),
          title: change.what,
          description: change.why,
        }),
        pullRequest(`station-pr-${change.number}`, change.pull, {
          occurredAt: at(6 + i, "09:00"),
          user: engineer,
          ...prDetails,
        }),
        pullRequest(`station-merge-${change.number}`, change.pull, {
          action: "closed",
          occurredAt: at(6 + i, "12:00"),
          user: engineer,
          ...prDetails,
        }),
      ];
    }),
    {
      kind: "checkpoint",
      id: "station-before-production",
      expect: {
        workItems,
        chains: [
          {
            ref: workItems[0][0],
            subjects: workItems[0],
            excludeSubjects: workItems.slice(1).flat(),
          },
        ],
        fired: [],
      },
    },
    deployment(
      "station-release",
      repo,
      704,
      at(12, "11:00"),
      changes.map((change) => change.pull)
    ),
    {
      kind: "checkpoint",
      id: "station-after-production",
      expect: {
        workItems,
        links: workItems.map(([, pr]) => ({
          from: releaseSubject,
          to: pr,
          rel: "contains",
          tier: "asserted",
        })),
        chains: [
          {
            ref: releaseSubject,
            subjects: [releaseSubject, ...workItems.flat()],
          },
        ],
        people: [{ query: "Asha Moreno", personIds: [personId] }],
        searches: [
          {
            query: "grayscale packing slip",
            subjects: workItems[2],
            excludeSubjects: [releaseSubject],
          },
        ],
        fired: [{ trigger: releaseTrigger, delivery: "station-release" }],
      },
    },
    timelineProbe(
      "station-engineer-activity",
      personId,
      workItems.map(([, pr]) => pr).reverse()
    ),
  ],
};
