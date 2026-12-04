import type { Clusters } from "./clusters";
import type { OrgIndex, SubjectInfo } from "./org-index";

const LINES = 6;
const WIDTH = 160;

const clip = (value: string) =>
  value.length > WIDTH ? `${value.slice(0, WIDTH)}…` : value;

const lineOf = (info: SubjectInfo, index: OrgIndex) => {
  switch (info.kind) {
    case "pr":
    case "ticket":
    case "commit":
    case "session":
      return `${info.kind}: ${clip(info.title)}`;
    case "message": {
      const thread = index.threads.get(info.subject);
      return thread ? `slack thread: ${clip(thread.text.trim())}` : undefined;
    }
    default:
      return;
  }
};

export type Related = (subject: string) => readonly string[];

export const relatedOf = (index: OrgIndex, clusters: Clusters): Related => {
  const members = new Map<string, SubjectInfo[]>();
  for (const info of index.subjects.values()) {
    const root = clusters.find(info.subject);
    const list = members.get(root) ?? [];
    list.push(info);
    members.set(root, list);
  }
  return (subject) =>
    (members.get(clusters.find(subject)) ?? [])
      .filter((info) => info.subject !== subject)
      .flatMap((info) => lineOf(info, index) ?? [])
      .slice(0, LINES);
};
