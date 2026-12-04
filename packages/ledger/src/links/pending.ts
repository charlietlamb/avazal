import { emptyFindings, type Findings, merge } from "./proposal";

type Waiter = (target: string) => Findings;

const WAITERS_PER_KEY = 64;

export class Pending {
  private readonly once = new Map<string, Waiter[]>();
  private readonly standing = new Map<string, Waiter[]>();

  wait(key: string, waiter: Waiter) {
    push(this.once, key, waiter);
  }

  watch(key: string, waiter: Waiter) {
    push(this.standing, key, waiter);
  }

  release(key: string, target: string) {
    const found = emptyFindings();
    for (const waiter of this.once.get(key) ?? []) {
      merge(found, waiter(target));
    }
    this.once.delete(key);
    for (const waiter of this.standing.get(key) ?? []) {
      merge(found, waiter(target));
    }
    return found;
  }

  get size() {
    let total = 0;
    for (const list of [...this.once.values(), ...this.standing.values()]) {
      total += list.length;
    }
    return total;
  }
}

const push = (map: Map<string, Waiter[]>, key: string, waiter: Waiter) => {
  const list = map.get(key) ?? [];
  if (list.length >= WAITERS_PER_KEY) {
    list.shift();
  }
  list.push(waiter);
  map.set(key, list);
};
