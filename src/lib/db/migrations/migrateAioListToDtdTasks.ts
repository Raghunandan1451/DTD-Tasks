import { IDBPDatabase, unwrap } from "idb";
import { MarkdownLogEntry } from "@src/lib/db/types";
import { AppDB, MARKDOWN_LOG_UNIQUE_INDEX } from "@src/lib/db/schema";

export const LEGACY_DB_NAME = "AIO-List";
const LEGACY_MIGRATION_KEY = "__system:db-migration:AIO-List-to-DTD-Tasks:v1";

type AppStoreName = "data" | "journal" | "markdownLog" | "boards";

const APP_STORE_NAMES: AppStoreName[] = [
	"data",
	"journal",
	"markdownLog",
	"boards",
];

interface StoreSnapshot {
	name: AppStoreName;
	keys: IDBValidKey[];
	values: unknown[];
}

// IDBRequest: A database operation and its eventual result.
const requestResult = <T>(request: IDBRequest<T>): Promise<T> =>
	new Promise((resolve, reject) => {
		request.onsuccess = () => resolve(request.result);
		request.onerror = () =>
			reject(request.error ?? new Error("IndexedDB request failed"));
	});
// IDBTransaction: A unit that groups multiple database operations into a single atomic operation.
const transactionComplete = (tx: IDBTransaction): Promise<void> =>
	new Promise((resolve, reject) => {
		tx.oncomplete = () => resolve();
		tx.onabort = () =>
			reject(tx.error ?? new Error("IndexedDB transaction aborted"));
		tx.onerror = () =>
			reject(tx.error ?? new Error("IndexedDB transaction failed"));
	});

/**
 * Opens an existing database without accidentally leaving a new,
 * empty database behind when the requested database does not exist.
 */
const openExistingDatabase = (name: string): Promise<IDBDatabase | null> =>
	new Promise((resolve, reject) => {
		const request = indexedDB.open(name);
		let attemptedCreation = false;

		request.onupgradeneeded = (event) => {
			if ((event as IDBVersionChangeEvent).oldVersion === 0) {
				attemptedCreation = true;
				request.transaction?.abort();
			}
		};

		request.onsuccess = () => {
			const db = request.result;

			if (attemptedCreation) {
				db.close();
				resolve(null);
				return;
			}

			resolve(db);
		};

		request.onerror = () => {
			if (attemptedCreation && request.error?.name === "AbortError") {
				resolve(null);
				return;
			}

			reject(
				request.error ?? new Error("Could not open legacy database"),
			);
		};
	});

/** Reads all records from the legacy database without modifying it. */
const readLegacyDatabase = async (
	legacyDb: IDBDatabase,
): Promise<StoreSnapshot[]> => {
	const snapshots: StoreSnapshot[] = [];

	for (const name of APP_STORE_NAMES) {
		if (!legacyDb.objectStoreNames.contains(name)) continue;

		const tx = legacyDb.transaction(name, "readonly");
		const done = transactionComplete(tx);
		const store = tx.objectStore(name);

		const [keys, values] = await Promise.all([
			requestResult(store.getAllKeys()),
			requestResult(store.getAll()),
			done,
		]).then(([keys, values]) => [keys, values] as const);

		snapshots.push({ name, keys, values });
	}

	return snapshots;
};

/**
 * Merges legacy records into the new database.
 * Existing target records always take priority.
 */
const mergeLegacyRecords = async (
	targetDb: IDBPDatabase<AppDB>,
	snapshots: StoreSnapshot[],
): Promise<void> => {
	const nativeDb = unwrap(targetDb);

	const tx = nativeDb.transaction(APP_STORE_NAMES, "readwrite");
	const done = transactionComplete(tx);

	try {
		const dataStore = tx.objectStore("data");

		// Prevent a previously completed migration from running again.
		const migrationMarker = await requestResult(
			dataStore.get(LEGACY_MIGRATION_KEY),
		);

		if (migrationMarker) {
			await done;
			return;
		}

		for (const snapshot of snapshots) {
			const store = tx.objectStore(snapshot.name);

			for (let i = 0; i < snapshot.keys.length; i++) {
				const key = snapshot.keys[i];
				const value = snapshot.values[i];

				// The data store uses out-of-line keys.
				if (snapshot.name === "data") {
					const existing = await requestResult(store.get(key));

					if (existing === undefined) {
						await requestResult(store.put(value, key));
					}

					continue;
				}

				// The remaining stores use "id" as their key path.
				const existing = await requestResult(store.get(key));

				if (existing !== undefined) continue;

				// markdownLog also has a unique compound index.
				if (snapshot.name === "markdownLog") {
					const entry = value as MarkdownLogEntry;

					const conflictingEntry = await requestResult(
						store
							.index(MARKDOWN_LOG_UNIQUE_INDEX)
							.get([entry.fileId, entry.day, entry.action]),
					);

					if (conflictingEntry !== undefined) continue;
				}

				await requestResult(store.put(value));
			}
		}

		// This marker commits atomically with the imported records.
		await requestResult(
			dataStore.put(
				{
					source: LEGACY_DB_NAME,
					completedAt: Date.now(),
				},
				LEGACY_MIGRATION_KEY,
			),
		);

		await done;
	} catch (error) {
		try {
			tx.abort();
		} catch {
			// The transaction may already have completed or aborted.
		}

		await done.catch(() => undefined);
		throw error;
	}
};

/** Migrates AIO-List data into DTD-Tasks when the legacy database exists. */
export const migrateAioListToDtdTasks = async (
	targetDb: IDBPDatabase<AppDB>,
): Promise<void> => {
	const legacyDb = await openExistingDatabase(LEGACY_DB_NAME);

	if (!legacyDb) return;

	try {
		const snapshots = await readLegacyDatabase(legacyDb);

		if (snapshots.length === 0) return;

		await mergeLegacyRecords(targetDb, snapshots);
	} finally {
		legacyDb.close();
	}
};
