import { Effect, Layer, Option } from "effect";
import { LedgerDatabase } from "../../src/db/ledger-database";
import { ProfileContacts } from "../../src/identity/match/contacts/profile-contacts";
import { PhotoReader } from "../../src/identity/match/photo-reader";
import { saveRoster } from "../../src/identity/match/store/roster";
import { live, note } from "../support/notes";
import { append, seedSource } from "../support/test-store";
import { FIXTURE } from "./match-fixtures";

const byId = new Map(
  FIXTURE.map((actor) => [actor.actor.split(":").at(-1), actor])
);

const imageOf = (actor: string) => {
  const id = actor.split(":").at(-1);
  return actor.startsWith("slack:")
    ? `https://avatars.slack-edge.com/${id}.jpg`
    : `https://avatars.githubusercontent.com/${id}`;
};

export const FakeContacts = Layer.succeed(ProfileContacts, {
  read: (_orgId, actors) =>
    Effect.succeed(
      new Map(
        actors.flatMap((actor) => {
          const found = FIXTURE.find((one) => one.actor === actor);
          return found && !actor.startsWith("linear:")
            ? [
                [
                  actor,
                  Option.some({
                    names: found.profileNames ?? [],
                    emails: found.emails ?? [],
                    team: !found.outside,
                  }),
                ] as const,
              ]
            : [];
        })
      )
    ),
});

export const FakePhotos = Layer.succeed(PhotoReader, {
  print: (url) => {
    const id = new URL(url).pathname.split("/").at(-1)?.replace(".jpg", "");
    const photo = byId.get(id)?.photo;
    return Effect.succeed(
      Option.some(
        photo
          ? { kind: "custom" as const, hash: photo }
          : { kind: "generic" as const }
      )
    );
  },
});

export const DAY_MS = 86_400_000;

export const FailingContacts = Layer.succeed(ProfileContacts, {
  read: (_orgId, actors) =>
    Effect.succeed(
      new Map(actors.map((actor) => [actor, Option.none()] as const))
    ),
});

export const FailingPhotos = Layer.succeed(PhotoReader, {
  print: () => Effect.succeed(Option.none()),
});

export const ORG = "org_identity_matcher";
const SOURCE = "src_people";

export const seed = Effect.gen(function* () {
  yield* seedSource(ORG, SOURCE);
  const events = FIXTURE.filter(
    ({ actor }) => !actor.startsWith("linear:")
  ).map(({ actor, name }, index) => {
    const item = note(index, { actor });
    return {
      ...item,
      event: {
        ...item.event,
        data: { actorName: name, actorImage: imageOf(actor) },
      },
    };
  });
  yield* append(ORG, live(SOURCE, events));
  const linear = FIXTURE.filter(({ actor }) => actor.startsWith("linear:"));
  yield* saveRoster(
    yield* LedgerDatabase,
    ORG,
    "linear",
    linear.map(({ actor, name, emails }) => ({
      actor,
      contact: { names: [name], emails: emails ?? [] },
    }))
  );
});
