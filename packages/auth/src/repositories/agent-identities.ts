import { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { Database } from "@avazal/db/client";
import { agentIdentity, member as memberTable, user } from "@avazal/db/schema";
import { isUniqueViolation } from "@avazal/db/unique-violation";
import { permits } from "@avazal/schema/access/org-permissions";
import {
  type AgentIdentity,
  AgentIdentityId,
  DEFAULT_MODEL,
  type IdentityDraft,
  type IdentityPatch,
  type IdentityPicture,
  makePicture,
  modelProblem,
  nameLooksTaken,
} from "@avazal/schema/agents/identity";
import {
  HandleTaken,
  IdentityInvalid,
  IdentityNotFound,
} from "@avazal/schema/agents/identity-api";
import { makeBrandedId } from "@avazal/schema/ids/make-id";
import type { Member } from "@avazal/schema/principal";
import { and, asc, eq, getTableColumns, or, type SQL, sql } from "drizzle-orm";
import { Array as Arr, Clock, Context, Effect, Layer, Option } from "effect";
import {
  frontsTaken,
  SealedIdentities,
  takenField,
  toIdentity,
} from "./agent-identity-rows";

export interface IdentityOwner {
  readonly organizationId: string;
  readonly userId: string;
}

export interface AgentIdentitiesShape {
  readonly create: (
    member: Member,
    draft: IdentityDraft
  ) => Effect.Effect<AgentIdentity, HandleTaken | IdentityInvalid>;
  readonly find: (
    organizationId: string,
    identityId: AgentIdentityId
  ) => Effect.Effect<Option.Option<AgentIdentity>>;
  readonly get: (
    member: Member,
    identityId: AgentIdentityId
  ) => Effect.Effect<AgentIdentity, IdentityNotFound>;
  readonly list: (member: Member) => Effect.Effect<readonly AgentIdentity[]>;
  readonly ownedBy: (
    owner: IdentityOwner
  ) => Effect.Effect<readonly AgentIdentity[]>;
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
  ) => Effect.Effect<
    AgentIdentity,
    IdentityNotFound | HandleTaken | IdentityInvalid
  >;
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

const looksLikePerson = () =>
  new HandleTaken({
    field: "name",
    message: "That name belongs to a person or app here. Pick another.",
  });

const managesAgents = (member: Member) =>
  permits(member.role, { agent: ["manage"] });

const ownedBy = (owner: IdentityOwner) =>
  and(
    eq(agentIdentity.organizationId, owner.organizationId),
    eq(agentIdentity.ownerUserId, owner.userId)
  );

const editable = (member: Member) =>
  managesAgents(member)
    ? and(
        eq(agentIdentity.organizationId, member.organizationId),
        or(
          eq(agentIdentity.ownerUserId, member.userId),
          eq(agentIdentity.scope, "org")
        )
      )
    : ownedBy(member);

const editableOne = (member: Member, identityId: AgentIdentityId) =>
  and(editable(member), eq(agentIdentity.id, identityId));

const { photo: _photo, ...listed } = getTableColumns(agentIdentity);

const pictureOf = (
  picture: IdentityPicture | undefined,
  photo: Uint8Array | undefined,
  current?: IdentityPicture
) =>
  Effect.gen(function* () {
    if (photo !== undefined) {
      return { picture: yield* makePicture, photo };
    }
    return picture === undefined || picture === current
      ? {}
      : { picture, photo: null };
  });

const checkModel = (identity: Parameters<typeof modelProblem>[0]) => {
  const problem = modelProblem(identity);
  return problem === null
    ? Effect.void
    : Effect.fail(new IdentityInvalid({ message: problem }));
};

export const AgentIdentitiesLive = Layer.effect(
  AgentIdentities,
  Effect.gen(function* () {
    const db = yield* Database;
    const sealed = yield* SealedTables;
    const now = Effect.map(Clock.currentTimeMillis, (ms) => new Date(ms));

    const select = (where: SQL | undefined) =>
      Effect.promise(() =>
        db
          .select({
            ...listed,
            uploaded: sql<boolean>`${agentIdentity.photo} is not null`,
            transferredFromName: user.name,
          })
          .from(agentIdentity)
          .leftJoin(
            user,
            eq(user.id, sql`${agentIdentity.transfer}->>'fromUserId'`)
          )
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
        Effect.catchAll(
          (error): Effect.Effect<never, IdentityInvalid | HandleTaken> => {
            if (!isUniqueViolation(error)) {
              return Effect.die(error);
            }
            return Effect.fail(
              frontsTaken(error)
                ? new IdentityInvalid({
                    message:
                      "Another identity already speaks for that connection.",
                  })
                : taken(error)
            );
          }
        )
      );

    const checkName = (organizationId: string, name: string | undefined) =>
      name === undefined
        ? Effect.void
        : Effect.promise(() =>
            db
              .select({ name: user.name })
              .from(memberTable)
              .innerJoin(user, eq(user.id, memberTable.userId))
              .where(eq(memberTable.organizationId, organizationId))
          ).pipe(
            Effect.flatMap((people) =>
              nameLooksTaken(
                name,
                people.map((person) => person.name)
              )
                ? Effect.fail(looksLikePerson())
                : Effect.void
            )
          );

    const list = Effect.fn("AgentIdentities.list")(function* (member: Member) {
      return yield* select(editable(member));
    });

    const owned = Effect.fn("AgentIdentities.ownedBy")(function* (
      owner: IdentityOwner
    ) {
      return yield* select(ownedBy(owner));
    });

    const get = Effect.fn("AgentIdentities.get")(function* (
      member: Member,
      identityId: AgentIdentityId
    ) {
      const [found] = yield* select(editableOne(member, identityId));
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
      const values = { ...DEFAULT_MODEL, ...fields };
      yield* checkModel(values);
      yield* checkName(member.organizationId, values.name);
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
          ...values,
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
      yield* checkModel({ ...current, ...rest });
      yield* checkName(
        member.organizationId,
        rest.name === current.name ? undefined : rest.name
      );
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
          .where(editableOne(member, identityId))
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
          .where(editableOne(member, identityId))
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
      ownedBy: owned,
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
