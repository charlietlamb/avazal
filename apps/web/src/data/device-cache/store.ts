const DATABASE = "avazal-device-cache";
const ENTRIES = "entries";

let opened: Promise<IDBDatabase> | null = null;

const done = <T>(request: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

const database = () => {
  opened ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DATABASE, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(ENTRIES);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  return opened;
};

const entries = async (mode: IDBTransactionMode) =>
  (await database()).transaction(ENTRIES, mode).objectStore(ENTRIES);

export const readEntry = async <T>(key: string) =>
  (await done((await entries("readonly")).get(key))) as T | undefined;

export const writeEntry = async (key: string, value: unknown) => {
  await done((await entries("readwrite")).put(value, key));
};

export const writeEntries = async (
  puts: readonly (readonly [string, unknown])[],
  deletes: readonly string[]
) => {
  const store = await entries("readwrite");
  await Promise.all([
    ...puts.map(([key, value]) => done(store.put(value, key))),
    ...deletes.map((key) => done(store.delete(key))),
  ]);
};

export const clearEntries = async () => {
  await done((await entries("readwrite")).clear());
};

export const deleteEntry = async (key: string) => {
  await done((await entries("readwrite")).delete(key));
};
