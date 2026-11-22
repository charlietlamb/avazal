import {
  COMPANIES,
  type CompanyKey,
  contacts,
  type RequestKey,
  type StoryRequest,
} from "@avazal/fixtures/story";
import {
  bullets,
  METRICS,
  numbered,
  prLink,
  requestsFor,
  requestTable,
  staffName,
} from "./shared";
import type { DemoFile } from "./types";

export interface CustomerSpec {
  readonly commercial: readonly string[];
  readonly company: CompanyKey;
  readonly nextSteps: readonly string[];
  readonly risks: readonly string[];
  readonly summary: string;
}

const contactLines = (company: CompanyKey) =>
  bullets(
    contacts
      .filter((contact) => contact.employer === company)
      .map(
        (contact) =>
          `**${contact.name}**, ${contact.title} (${contact.relationship}), ${contact.email}`
      )
  );

const requestDetails = (
  entries: readonly (readonly [RequestKey, StoryRequest])[]
) =>
  entries
    .map(([, request]) => {
      const pull =
        request.pull === undefined
          ? ""
          : ` Pull request: ${prLink(request.pull)}.`;
      const prd = request.prd === undefined ? "" : ` PRD: ${request.prd}.`;
      return `### ${request.title}\n\n${request.summary} Priority ${request.priority}, owned by ${staffName(request.owner)}.${pull}${prd}`;
    })
    .join("\n\n");

export const customerFile = (spec: CustomerSpec): DemoFile => {
  const name = COMPANIES[spec.company].name;
  const entries = requestsFor(spec.company);
  return {
    name: `${name} requests`,
    markdown: `# ${name}: customer requests

${spec.summary}

## Contacts

${contactLines(spec.company)}

## Commercial status

${bullets(spec.commercial)}

Brindle context: ${METRICS.arr} ARR across ${METRICS.customers} customers, ${METRICS.enterprise} on enterprise commitments.

## Requests

${requestTable(entries)}

${requestDetails(entries)}

## Risks

${bullets(spec.risks)}

## Next steps

${numbered(spec.nextSteps)}
`,
  };
};
