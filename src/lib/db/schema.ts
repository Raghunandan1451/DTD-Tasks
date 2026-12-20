import type { DBSchema } from "idb";
import type {
	Board,
	JournalEntry,
	MarkdownAction,
	MarkdownLogEntry,
} from "@src/lib/db/types";

/** Unique index that makes [fileId, day, action] a natural upsert key. */
export const MARKDOWN_LOG_UNIQUE_INDEX = "fileId_day_action";

export interface AppDB extends DBSchema {
	data: {
		key: string;
		value: unknown;
	};
	journal: {
		key: string;
		value: JournalEntry;
		indexes: { createdAt: number };
	};
	markdownLog: {
		key: string;
		value: MarkdownLogEntry;
		indexes: {
			day: string;
			fileId_day_action: [string, string, MarkdownAction];
		};
	};
	boards: {
		key: string;
		value: Board;
		indexes: { updatedAt: number };
	};
}
