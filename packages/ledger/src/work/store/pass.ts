import type { LinkModel } from "../../links/model/link-model";
import type { LedgerTx } from "../../store/ledger-db";
import { componentsOf } from "../components";
import { workIdOf } from "../ids";
import { planWork } from "../plan";
import { anchorsOf, statesOf } from "./anchors";
import { attachMembers } from "./attachments";
import { closure } from "./closure";
import { dirtySubjects } from "./dirty";
import { emitLifecycle } from "./emit";
import { readItems, writeItems } from "./items-repository";
import { loggedItems } from "./lifecycle-log";
import { reconcileMembers } from "./members-write";
import { settleClosed } from "./settle";
import { lazySeq, type Run } from "./tx-rows";

export interface PassDeps {
  readonly model: LinkModel;
  readonly now: Date;
  readonly orgId: string;
  readonly run: Run;
}

export const derivePass =
  ({ model, now, orgId, run }: PassDeps, after: number) =>
  async (tx: LedgerTx, floor: number) => {
    const emitter = { floor, now, orgId, run };
    const seq = lazySeq(tx);
    const dirty = await dirtySubjects(tx, orgId, floor, after);
    const { nodes, edges, oldWork } = await closure(tx, orgId, floor, dirty);
    const anchors = await anchorsOf(tx, orgId, floor, model, nodes);
    const components = componentsOf(orgId, nodes, edges, anchors);
    const written = [0];
    if (nodes.length > 0) {
      const ids = [
        ...new Set([
          ...oldWork.values(),
          ...[...anchors.keys()].map((subject) => workIdOf(orgId, subject)),
        ]),
      ];
      const plan = planWork({
        orgId,
        floor,
        components,
        oldWork,
        old: await readItems(tx, orgId, ids),
        logged: await loggedItems(tx, run, orgId, ids),
        states: await statesOf(tx, run, orgId, floor, [...anchors.keys()]),
      });
      await writeItems(tx, orgId, seq.next, plan.items);
      await reconcileMembers(
        tx,
        orgId,
        seq.next,
        nodes,
        ["part_of"],
        plan.members
      );
      await attachMembers(tx, orgId, floor, seq.next, nodes);
      written.push(
        await seq.taken(),
        await emitLifecycle(emitter, tx, plan.events)
      );
    }
    written.push(await settleClosed(emitter, tx));
    return { seq: Math.max(...written), result: floor };
  };
