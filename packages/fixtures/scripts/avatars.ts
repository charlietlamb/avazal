import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { avatarPeople, PUBLIC_DIR, renderAvatar } from "../src/avatars";
import { AVATARS } from "../src/story";

const folder = join(PUBLIC_DIR, AVATARS);

rmSync(folder, { recursive: true, force: true });
mkdirSync(folder, { recursive: true });
for (const person of avatarPeople) {
  writeFileSync(join(PUBLIC_DIR, person.avatar), renderAvatar(person.name));
}
console.log(`wrote ${avatarPeople.length} avatars to ${folder}`);
