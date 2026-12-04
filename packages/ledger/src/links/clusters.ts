import type { LinkRel } from "./link";
import { clusterRels } from "./policy";
import { type SubjectKind, subjectKind } from "./subject-kind";

export interface Edge {
  readonly from: string;
  readonly rel: LinkRel;
  readonly to: string;
}

export class Clusters {
  private readonly parent = new Map<string, string>();

  find(subject: string): string {
    if (!this.parent.has(subject)) {
      this.parent.set(subject, subject);
      return subject;
    }
    let root = subject;
    for (let next = this.parent.get(root); next && next !== root; ) {
      root = next;
      next = this.parent.get(root);
    }
    for (let node = subject; node !== root; ) {
      const next = this.parent.get(node) ?? root;
      this.parent.set(node, root);
      node = next;
    }
    return root;
  }

  union(a: string, b: string) {
    const left = this.find(a);
    const right = this.find(b);
    if (left !== right) {
      this.parent.set(right, left);
    }
    this.parent.set(a, this.find(a));
    this.parent.set(b, this.find(b));
  }

  add(edge: Edge) {
    if (clusterRels.has(edge.rel)) {
      this.union(edge.from, edge.to);
    }
  }

  groups() {
    const out = new Map<string, string[]>();
    for (const subject of this.parent.keys()) {
      const root = this.find(subject);
      const members = out.get(root) ?? [];
      members.push(subject);
      out.set(root, members);
    }
    return out;
  }

  kinds() {
    const out = new Map<string, Set<SubjectKind>>();
    for (const [root, members] of this.groups()) {
      out.set(root, new Set(members.map(subjectKind)));
    }
    return out;
  }
}
