import { arenaTier } from "../arena/tiers";

const { world, focals } = await arenaTier("L1", "dev");
const needle = process.argv[2] ?? "";
for (const link of world.truth.links.filter(
  ({ to, fromSubject, from }) =>
    to.includes(needle) || fromSubject.includes(needle) || from.includes(needle)
)) {
  process.stdout.write(
    `${link.from} (${link.fromSubject}) -[${link.rel}/${link.evidence}]-> ${link.to} item=${link.workItem}\n`
  );
}
for (const focal of focals.filter(({ subject }) => subject.includes(needle))) {
  process.stdout.write(`focal ${focal.id} ${focal.type} ${focal.subject}\n`);
}
