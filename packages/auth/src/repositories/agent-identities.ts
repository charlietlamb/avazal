import { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { Database } from "@avazal/db/client";
import { agentIdentity } from "@avazal/db/schema";
import { isUniqueViolation } from "@avazal/db/unique-violation";
import {
  type AgentIdentity,
  AgentIdentityId,
  type IdentityDraft,
  type IdentityPatch,
  type IdentityPicture,
  makePicture,
} from "@avazal/schema/agents/identity";
import {
  HandleTaken,
  IdentityNotFound,
} from "@avazal/schema/agents/identity-api";
import { makeBrandedId } from "@avazal/schema/ids/make-id";
import type { Member } from "@avazal/schema/principal";
import { and, asc, eq, getTableColumns, type SQL } from "drizzle-orm";
import { Array as Arr, Clock, Context, Effect, Layer, Option } from "effect";
import {
  SealedIdentities,
  takenField,
  toIdentity,
} from "./agent-identity-rows";

export interface AgentIdentitiesShape {
  readonly create: (
    member: Member,
    draft: IdentityDraft
  ) => Effect.Effect<AgentIdentity, HandleTaken>;
  readonly find: (
    organizationId: string,
    identityId: AgentIdentityId
  ) => Effect.Effect<Option.Option<AgentIdentity>>;
  readonly get: (
    member: Member,
    identityId: AgentIdentityId
  ) => Effect.Effect<AgentIdentity, IdentityNotFound>;
  readonly list: (member: Member) => Effect.Effect<readonly AgentIdentity[]>;
  readonly photo: (
    picture: IdentityPicture
  ) => Effect.Effect<Option.Option<Uint8Array>>;
  readonly remove: (
    member: Member,
    identityId: AgentIdentityId
  ) => Effect.Effect<void, IdentityNotFound>;
  readonly update: (
    member: Member,
    identityId: AgentIdentityId,
    patch: IdentityPatch
  ) => Effect.Effect<AgentIdentity, IdentityNotFound | HandleTaken>;
}

export class AgentIdentities extends Context.Tag(
  "@avazal/auth/AgentIdentities"
)<AgentIdentities, AgentIdentitiesShape>() {}

const notFound = () =>
  new IdentityNotFound({ message: "No identity with that id is yours." });

const taken = (error: unknown) => {
  const field = takenField(error);
  return new HandleTaken({
    field,
    message: `Another identity in this workspace already uses that ${field}.`,
  });
};

const owned = (member: Member, identityId: AgentIdentityId) =>
  and(
    eq(agentIdentity.organizationId, member.organizationId),
    eq(agentIdentity.ownerUserId, member.userId),
    eq(agentIdentity.id, identityId)
  );

const { photo: _photo, ...listed } = getTableColumns(agentIdentity);

const pictureOf = Effect.fn("AgentIdentities.pictureOf")(function* (
  picture: IdentityPicture | undefined,
  photo: Uint8Array | undefined,
  current?: IdentityPicture
) {
  if (photo !== undefined) {
    return { picture: yield* makePicture, photo };
  }
  return picture === undefined || picture === current
    ? {}
    : { picture, photo: null };
});

export const AgentIdentitiesLive = Layer.effect(
  AgentIdentities,
  Effect.gen(function* () {
    const db = yield* Database;
    const sealed = yield* SealedTables;
    const now = Effect.map(Clock.currentTimeMillis, (ms) => new Date(ms));

    const select = (where: SQL | undefined) =>
      Effect.promise(() =>
        db
          .select(listed)
          .from(agentIdentity)
          .where(where)
          .orderBy(asc(agentIdentity.createdAt))
      ).pipe(
        Effect.flatMap((rows) => sealed.open(SealedIdentities, rows)),
        Effect.orDie,
        Effect.map(Arr.map(toIdentity))
      );

    const sealInstructions = (
      organizationId: string,
      id: string,
      instructions: string
    ) =>
      sealed
        .seal(SealedIdentities, [{ id, organizationId, instructions }])
        .pipe(
          Effect.flatMap(Arr.head),
          Effect.orDie,
          Effect.map((row) => row.instructions as Uint8Array | null)
        );

    const write = <A>(run: () => Promise<A>) =>
      Effect.tryPromise({ try: run, catch: (error) => error }).pipe(
        Effect.catchAll((error) =>
          isUniqueViolation(error)
            ? Effect.fail(taken(error))
            : Effect.die(error)
        )
      );

    const list = Effect.fn("AgentIdentities.list")(function* (member: Member) {
      return yield* select(
        and(
          eq(agentIdentity.organizationId, member.organizationId),
          eq(agentIdentity.ownerUserId, member.userId)
        )
      );
    });

    const get = Effect.fn("AgentIdentities.get")(function* (
      member: Member,
      identityId: AgentIdentityId
    ) {
      const [found] = yield* select(owned(member, identityId));
      return found ?? (yield* notFound());
    });

    const find = Effect.fn("AgentIdentities.find")(function* (
      organizationId: string,
      identityId: AgentIdentityId
    ) {
      const rows = yield* select(
        and(
          eq(agentIdentity.organizationId, organizationId),
          eq(agentIdentity.id, identityId)
        )
      );
      return Arr.head(rows);
    });

    const create = Effect.fn("AgentIdentities.create")(function* (
      member: Member,
      draft: IdentityDraft
    ) {
      const id = yield* makeBrandedId(AgentIdentityId, "agid");
      const at = yield* now;
      const { picture, photo, ...fields } = draft;
      const art = {
        picture: yield* makePicture,
        ...(yield* pictureOf(picture, photo)),
      };
      const instructions = yield* sealInstructions(
        member.organizationId,
        id,
        draft.instructions
      );
      yield* write(() =>
        db.insert(agentIdentity).values({
          ...fields,
          id,
          ...art,
          instructions,
          organizationId: member.organizationId,
          ownerUserId: member.userId,
          createdAt: at,
          updatedAt: at,
        })
      );
      return yield* get(member, id).pipe(Effect.orDie);
    });

    const update = Effect.fn("AgentIdentities.update")(function* (
      member: Member,
      identityId: AgentIdentityId,
      patch: IdentityPatch
    ) {
      const current = yield* get(member, identityId);
      const { instructions, picture, photo, ...rest } = patch;
      const art = yield* pictureOf(picture, photo, current.picture);
      const sealedInstructions =
        instructions === undefined
          ? {}
          : {
              instructions: yield* sealInstructions(
                member.organizationId,
                identityId,
                instructions
              ),
            };
      const updatedAt = yield* now;
      yield* write(() =>
        db
          .update(agentIdentity)
          .set({ ...rest, ...art, ...sealedInstructions, updatedAt })
          .where(owned(member, identityId))
      );
      return yield* get(member, identityId);
    });

    const remove = Effect.fn("AgentIdentities.remove")(function* (
      member: Member,
      identityId: AgentIdentityId
    ) {
      const deleted = yield* Effect.promise(() =>
        db
          .delete(agentIdentity)
          .where(owned(member, identityId))
          .returning({ id: agentIdentity.id })
      );
      if (deleted.length === 0) {
        return yield* notFound();
      }
    });

    const photo = Effect.fn("AgentIdentities.photo")(function* (
      picture: IdentityPicture
    ) {
      const [row] = yield* Effect.promise(() =>
        db
          .select({ photo: agentIdentity.photo })
          .from(agentIdentity)
          .where(eq(agentIdentity.picture, picture))
      );
      return Option.fromNullable(row?.photo);
    });

    return AgentIdentities.of({
      list,
      get,
      find,
      create,
      update,
      remove,
      photo,
    });
  })
);

export const ownsIdentity = (member: Member, identity: AgentIdentity) =>
  identity.ownerUserId === member.userId && identity.enabled;

export const findOwned = (
  identities: AgentIdentitiesShape,
  member: Member,
  identityId: AgentIdentityId
) =>
  Effect.map(identities.find(member.organizationId, identityId), (found) =>
    Option.filter(found, (identity) => ownsIdentity(member, identity))
  );
