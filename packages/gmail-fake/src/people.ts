export interface FakeOtherContactInput {
  readonly email: string;
  readonly name?: string;
}

export interface FakePersonInput extends FakeOtherContactInput {
  readonly company?: string;
  readonly emails?: readonly string[];
  readonly photoUrl?: string;
  readonly title?: string;
}

type Source = "connection" | "other";

interface OtherContact extends FakePersonInput {
  readonly deleted: boolean;
  readonly resourceName: string;
  readonly source: Source;
  readonly version: number;
}

export interface PeopleState {
  readonly contacts: Map<string, OtherContact>;
  epoch: number;
  nextId: number;
  revoked: boolean;
  version: number;
}

export const makePeopleState = (): PeopleState => ({
  contacts: new Map(),
  epoch: 0,
  nextId: 0,
  revoked: false,
  version: 0,
});

const OTHER_CONTACTS_PATH = "/v1/otherContacts";
const CONNECTIONS_PATH = "/v1/people/me/connections";
const EXPIRED =
  "Sync token is expired. Clear local cache and retry call without the sync token.";

const peopleError = (code: number, status: string, message: string) =>
  Response.json({ error: { code, message, status } }, { status: code });

const expiredToken = () =>
  Response.json(
    {
      error: {
        code: 400,
        message: EXPIRED,
        status: "FAILED_PRECONDITION",
        details: [
          {
            "@type": "type.googleapis.com/google.rpc.ErrorInfo",
            reason: "EXPIRED_SYNC_TOKEN",
            domain: "people.googleapis.com",
          },
        ],
      },
    },
    { status: 400 }
  );

const save = (
  state: PeopleState,
  contact: Omit<OtherContact, "version">
): OtherContact => {
  state.version += 1;
  const saved = { ...contact, version: state.version };
  state.contacts.set(saved.resourceName, saved);
  return saved;
};

const addPerson = (
  state: PeopleState,
  input: FakePersonInput,
  source: Source
) => {
  state.nextId += 1;
  const collection = source === "other" ? "otherContacts" : "people";
  return save(state, {
    ...input,
    source,
    resourceName: `${collection}/c${state.nextId}`,
    deleted: false,
  }).resourceName;
};

export const addOtherContact = (state: PeopleState, input: FakePersonInput) =>
  addPerson(state, input, "other");

export const addConnection = (state: PeopleState, input: FakePersonInput) =>
  addPerson(state, input, "connection");

export const updatePerson = (
  state: PeopleState,
  resourceName: string,
  patch: Partial<FakePersonInput>
) => {
  const contact = state.contacts.get(resourceName);
  if (contact !== undefined) {
    save(state, { ...contact, ...patch });
  }
};

export const removeOtherContact = (
  state: PeopleState,
  resourceName: string
) => {
  const contact = state.contacts.get(resourceName);
  if (contact !== undefined) {
    save(state, { ...contact, deleted: true });
  }
};

const resource = (contact: OtherContact, fields: ReadonlySet<string>) => {
  const etag = `%${contact.resourceName.split("/")[1]}-${contact.version}`;
  if (contact.deleted) {
    return {
      resourceName: contact.resourceName,
      etag,
      metadata: { deleted: true },
    };
  }
  return {
    resourceName: contact.resourceName,
    etag,
    ...(fields.has("names") && contact.name !== undefined
      ? { names: [{ displayName: contact.name }] }
      : {}),
    ...(fields.has("emailAddresses")
      ? {
          emailAddresses: (contact.emails ?? [contact.email]).map((value) => ({
            value,
          })),
        }
      : {}),
    ...(fields.has("photos") && contact.photoUrl !== undefined
      ? { photos: [{ url: contact.photoUrl }] }
      : {}),
    ...(fields.has("organizations") &&
    (contact.company !== undefined || contact.title !== undefined)
      ? {
          organizations: [
            {
              ...(contact.company === undefined
                ? {}
                : { name: contact.company }),
              ...(contact.title === undefined ? {} : { title: contact.title }),
            },
          ],
        }
      : {}),
  };
};

const tokenVersion = (state: PeopleState, token: string) => {
  const [epoch, version] = token.split("-").map(Number);
  return epoch === state.epoch && Number.isInteger(version)
    ? version
    : undefined;
};

export const isPeoplePath = (path: string) =>
  path === OTHER_CONTACTS_PATH || path === CONNECTIONS_PATH;

export const handlePeople = (
  state: PeopleState,
  request: Request,
  url: URL
) => {
  const params = url.searchParams;
  const source: Source =
    url.pathname === CONNECTIONS_PATH ? "connection" : "other";
  const readMask = params.get(source === "other" ? "readMask" : "personFields");
  if (request.method !== "GET") {
    return peopleError(404, "NOT_FOUND", "Requested entity was not found.");
  }
  if (state.revoked) {
    return peopleError(
      403,
      "PERMISSION_DENIED",
      "Request had insufficient authentication scopes."
    );
  }
  if (readMask === null) {
    return peopleError(
      400,
      "INVALID_ARGUMENT",
      "Request must set field mask in 'readMask'."
    );
  }
  const token = params.get("syncToken");
  const since = token === null ? 0 : tokenVersion(state, token);
  if (since === undefined) {
    return expiredToken();
  }
  const fields = new Set(readMask.split(","));
  const contacts = [...state.contacts.values()].filter(
    (contact) =>
      contact.source === source &&
      contact.version > since &&
      (token !== null || !contact.deleted)
  );
  const start = Number(params.get("pageToken") ?? "0");
  const end = start + Math.min(Number(params.get("pageSize") ?? "100"), 1000);
  const last = end >= contacts.length;
  return Response.json({
    [source === "other" ? "otherContacts" : "connections"]: contacts
      .slice(start, end)
      .map((contact) => resource(contact, fields)),
    ...(last ? {} : { nextPageToken: String(end) }),
    ...(last && params.get("requestSyncToken") === "true"
      ? { nextSyncToken: `${state.epoch}-${state.version}` }
      : {}),
    totalSize: contacts.length,
  });
};
