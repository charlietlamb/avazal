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
  private readonly apart = new Map<string, Set<string>>();
  refused = 0;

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

  keepApart(a: string, b: string) {
    for (const [one, other] of [
      [a, b],
      [b, a],
    ] as const) {
      const root = this.find(one);
      const set = this.apart.get(root) ?? new Set<string>();
      set.add(other);
      this.apart.set(root, set);
    }
  }

  isApart(a: string, b: string) {
    return this.conflicts(this.find(a), this.find(b));
  }

  private conflicts(left: string, right: string) {
    for (const [root, other] of [
      [left, right],
      [right, left],
    ] as const) {
      for (const subject of this.apart.get(root) ?? []) {
        if (this.find(subject) === other) {
          return true;
        }
      }
    }
    return false;
  }

  union(a: string, b: string) {
    const left = this.find(a);
    const right = this.find(b);
    if (left === right) {
      return true;
    }
    if (this.conflicts(left, right)) {
      this.refused += 1;
      return false;
    }
    this.parent.set(right, left);
    const moved = this.apart.get(right);
    if (moved) {
      const kept = this.apart.get(left) ?? new Set<string>();
      for (const subject of moved) {
        kept.add(subject);
      }
      this.apart.set(left, kept);
      this.apart.delete(right);
    }
    return true;
  }

  add(edge: Edge) {
    return clusterRels.has(edge.rel) ? this.union(edge.from, edge.to) : false;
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
