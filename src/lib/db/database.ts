import { openDB, IDBPDatabase, IDBPTransaction, StoreNames, unwrap } from "idb";
import { migrateAioListToDtdTasks } from "@src/lib/db/migrations/migrateAioListToDtdTasks";
import { AppDB, MARKDOWN_LOG_UNIQUE_INDEX } from "@src/lib/db/schema";

export const DB_NAME = "DTD-Tasks";
// v5 adds the `boards` store for Nodes & Notes.
// v4 re-runs the (now idempotent) timeline store setup: a local database that
// reached v3 before those stores were being created would otherwise never get them.
export const DB_VERSION = 6;

/** v1 stored the removed Events page under this key. */
export const LEGACY_CALENDAR_KEY = "redux_calendar_data";
/** v2 parks old events here until the user downloads or skips them. */
export const LEGACY_EVENTS_PENDING_KEY = "legacy_events_pending";

export type DbStatus = "idle" | "blocked" | "error";

let status: DbStatus = "idle";
const listeners = new Set<(status: DbStatus) => void>();

const setStatus = (next: DbStatus) => {
	if (status === next) return;
	status = next;
	listeners.forEach((listener) => listener(next));
};

export const getDbStatus = (): DbStatus => status;

export const subscribeDbStatus = (
	listener: (status: DbStatus) => void,
): (() => void) => {
	listeners.add(listener);
	return () => {
		listeners.delete(listener);
	};
};

const hasEvents = (value: unknown): boolean =>
	typeof value === "object" &&
	value !== null &&
	"events" in value &&
	Array.isArray(value.events) &&
	value.events.length > 0;

type UpgradeTx = IDBPTransaction<AppDB, StoreNames<AppDB>[], "versionchange">;

/** Creates any missing timeline store or index; safe to run on any existing database. */
const ensureTimelineStores = (db: IDBPDatabase<AppDB>, tx: UpgradeTx): void => {
	const journal = db.objectStoreNames.contains("journal")
		? tx.objectStore("journal")
		: db.createObjectStore("journal", { keyPath: "id" });
	if (!journal.indexNames.contains("createdAt")) {
		journal.createIndex("createdAt", "createdAt");
	}

	const markdownLog = db.objectStoreNames.contains("markdownLog")
		? tx.objectStore("markdownLog")
		: db.createObjectStore("markdownLog", { keyPath: "id" });
	if (!markdownLog.indexNames.contains("day")) {
		markdownLog.createIndex("day", "day");
	}
	if (!markdownLog.indexNames.contains(MARKDOWN_LOG_UNIQUE_INDEX)) {
		markdownLog.createIndex(
			MARKDOWN_LOG_UNIQUE_INDEX,
			["fileId", "day", "action"],
			{ unique: true },
		);
	}
};

/** Creates the boards store and its index if missing; safe on any existing database. */
const ensureBoardsStore = (db: IDBPDatabase<AppDB>, tx: UpgradeTx): void => {
	const boards = db.objectStoreNames.contains("boards")
		? tx.objectStore("boards")
		: db.createObjectStore("boards", { keyPath: "id" });
	if (!boards.indexNames.contains("updatedAt")) {
		boards.createIndex("updatedAt", "updatedAt");
	}
};

let dbPromise: Promise<IDBPDatabase<AppDB>> | null = null;

export const getDB = (): Promise<IDBPDatabase<AppDB>> => {
	if (!dbPromise) {
		dbPromise = openDB<AppDB>(DB_NAME, DB_VERSION, {
			async upgrade(db, oldVersion, _newVersion, tx) {
				if (!db.objectStoreNames.contains("data")) {
					db.createObjectStore("data");
				}

				// Timeline stores.
				ensureTimelineStores(db, tx);
				ensureBoardsStore(db, tx);

				// v1 -> v2: Preserve legacy Events data for download.
				if (oldVersion > 0 && oldVersion < 2) {
					const store = tx.objectStore("data");
					const calendar = await store.get(LEGACY_CALENDAR_KEY);

					if (hasEvents(calendar)) {
						await store.put(calendar, LEGACY_EVENTS_PENDING_KEY);
					}

					await store.delete(LEGACY_CALENDAR_KEY);
				}

				// v6: Remove the obsolete journalImages store.
				const nativeDb = unwrap(db);

				if (
					oldVersion < 6 &&
					nativeDb.objectStoreNames.contains("journalImages")
				) {
					nativeDb.deleteObjectStore("journalImages");
				}
			},
			blocked() {
				setStatus("blocked");
			},
			blocking() {
				const closing = dbPromise;
				dbPromise = null;
				closing?.then((db) => db.close());
			},
			terminated() {
				dbPromise = null;
			},
		})
			.then(async (db) => {
				try {
					await migrateAioListToDtdTasks(db);
					setStatus("idle");
					return db;
				} catch (error) {
					db.close();
					throw error;
				}
			})
			.catch((error: unknown) => {
				dbPromise = null;
				setStatus("error");
				throw error;
			});
	}
	return dbPromise;
};

/**
 * High order function to wrap database operations and surface write failures through the status.
 * Surfaces write failures (quota exceeded and similar) through the status.
 */
export const withErrorStatus = async <T>(
	operation: () => Promise<T>,
): Promise<T> => {
	try {
		return await operation();
	} catch (error) {
		setStatus("error");
		throw error;
	}
};

export const getValue = async <T>(key: string): Promise<T | null> => {
	const db = await getDB();
	return ((await db.get("data", key)) as T | undefined) ?? null;
};

export const setValue = <T>(key: string, value: T): Promise<void> =>
	withErrorStatus(async () => {
		const db = await getDB();
		await db.put("data", value, key);
	});

export const deleteValue = (key: string): Promise<void> =>
	withErrorStatus(async () => {
		const db = await getDB();
		await db.delete("data", key);
	});

/** Test helper: close and forget the cached connection. */
export const resetDBForTests = async (): Promise<void> => {
	const open = dbPromise;
	dbPromise = null;
	if (open) (await open.catch(() => null))?.close();
	setStatus("idle");
};
