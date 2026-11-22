import { prdKey } from "@avazal/fixtures/demo-links";
import {
  COMPANIES,
  COMPANY,
  type ContactKey,
  REQUESTS,
  type RequestKey,
  type StoryRequest,
} from "@avazal/fixtures/story";
import { bullets, dueText, numbered, prLink, staffName, who } from "./shared";
import type { DemoFile } from "./types";

export interface PrdSpec {
  readonly alsoRequestedBy?: readonly ContactKey[];
  readonly functional: readonly string[];
  readonly goals: readonly string[];
  readonly metrics: readonly (readonly [string, string])[];
  readonly nonFunctional: readonly string[];
  readonly nonGoals: readonly string[];
  readonly openQuestions: readonly string[];
  readonly problem: string;
  readonly request: RequestKey;
  readonly rollout: readonly string[];
  readonly slug: string;
  readonly stories: readonly string[];
}

const header = (spec: PrdSpec) => {
  const request: StoryRequest = REQUESTS[spec.request];
  const requesters = [request.requester, ...(spec.alsoRequestedBy ?? [])]
    .map(who)
    .join("; ");
  const pull =
    request.pull === undefined
      ? ""
      : `\n**Implementation:** ${prLink(request.pull)}`;
  return `**Owner:** ${staffName(request.owner)}
**Customer:** ${COMPANIES[request.customer].name}
**Requested by:** ${requesters}
**Priority:** ${request.priority}, ${dueText(request.dueInDays)}
**Status:** ${request.status}${pull}`;
};

const table = (rows: readonly (readonly [string, string])[]) =>
  [
    "| Metric | Target |",
    "| --- | --- |",
    ...rows.map(([name, target]) => `| ${name} | ${target} |`),
  ].join("\n");

export const prdFile = (spec: PrdSpec): DemoFile => {
  const title = REQUESTS[spec.request].title;
  return {
    key: prdKey(spec.slug),
    name: `PRD: ${title}`,
    markdown: `# PRD: ${title}

${header(spec)}

## Problem

${spec.problem}

## Goals

${bullets(spec.goals)}

## Non-goals

${bullets(spec.nonGoals)}

## User stories

${bullets(spec.stories)}

## Functional requirements

${numbered(spec.functional)}

## Non-functional requirements

${bullets(spec.nonFunctional)}

## Success metrics

${table(spec.metrics)}

## Rollout plan

${numbered(spec.rollout)}

## Open questions

${bullets(spec.openQuestions)}

${COMPANY.name} product. Questions go to ${staffName(REQUESTS[spec.request].owner)} in the product channel.
`,
  };
};
