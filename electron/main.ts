// ── Imports ──
import {
	Menu,
	app,
	dialog,
	ipcMain,
	protocol,
	shell,
	type BrowserWindow,
	type IpcMainInvokeEvent,
} from "electron";
import path from "node:path";
import { promises as fs } from "node:fs";
import { watch, type FSWatcher } from "node:fs";
import type { FolderState } from "@src/lib/desktop/types";
import { readConfig, writeConfig } from "@shell/appConfig";
import { createWindow, DEV_URL } from "@shell/createWindow";
import { ORIGIN, registerProtocol, SCHEME } from "@shell/registerProtocol";
import {
	folderToOpen,
	inspectFolder,
	listDir,
	makeDir,
	prepareFolder,
	atomicWrite,
	readBinary,
	readText,
	renamePath,
	trashPath,
	writeBinary,
	writeText,
} from "@shell/folderService";

// ── Application configuration ──
// DEV_URL, DIST, test-only environment variables, and privileged scheme registration.
// Test-only switches. A packaged app ignores them.
if (!app.isPackaged && process.env.DTDTASKS_USER_DATA) {
	app.setPath("userData", process.env.DTDTASKS_USER_DATA);
}
const testSaveDir = app.isPackaged ? undefined : process.env.DTDTASKS_TEST_SAVE_DIR;
const testPick = app.isPackaged ? undefined : process.env.DTDTASKS_TEST_PICK_FOLDER;

protocol.registerSchemesAsPrivileged([
	{
		scheme: SCHEME,
		privileges: { standard: true, secure: true, supportFetchAPI: true },
	},
]);

// ── Shared application state ──
// root, pending, and mainWindow
let root: string | null = null;
/** A folder the user picked that still needs a yes from them. */
let pending: string | null = null;
let mainWindow: BrowserWindow | null = null;
let folderWatcher: FSWatcher | null = null;

function watchFolder(candidate: string) {
	folderWatcher?.close();
	try {
		folderWatcher = watch(candidate, { recursive: true }, (_event, filename) => {
			const name = filename?.toString().replace(/\\/g, "/").toLowerCase();
			if (!name || name.startsWith("finance/") || name.startsWith("journal/") || name.startsWith(".dtdtasks/activity/")) {
				mainWindow?.webContents.send("folder:changed");
			}
		});
		folderWatcher.on("error", () => { folderWatcher?.close(); folderWatcher = null; });
	} catch {
		folderWatcher = null;
	}
}

// ── Folder state management ──
const configDir = () => app.getPath("userData");

async function stateFor(candidate: string): Promise<FolderState> {
	const result = await inspectFolder(candidate);
	if (result.kind === "ok") {
		return acceptFolder(candidate);
	}
	root = null;
	if (result.kind === "problem") {
		return { status: "problem", path: candidate, problem: result.problem };
	}
	if (result.kind === "not-empty") {
		pending = candidate;
		return { status: "needs-confirm", path: candidate, reason: "not-empty" };
	}
	// Empty folder: safe to claim without asking.
	await prepareFolder(candidate);
	return acceptFolder(candidate);
}

async function acceptFolder(candidate: string): Promise<FolderState> {
	const result = await inspectFolder(candidate);
	if (result.kind !== "ok") {
		return {
			status: "problem",
			path: candidate,
			problem: result.kind === "problem" ? result.problem : "damaged-marker",
		};
	}
	root = candidate;
	pending = null;
	await writeConfig(configDir(), { dataFolder: candidate });
	watchFolder(candidate);
	return { status: "ready", path: candidate };
}

async function currentState(): Promise<FolderState> {
	const { dataFolder, skipDefaultDataFolder } = await readConfig(configDir());
	if (!dataFolder) {
		// Only the Windows installer creates this layout. Existing configurations
		// and manually selected data folders always take precedence.
		const applicationDir = path.dirname(process.execPath);
		if (app.isPackaged && process.platform === "win32" && !skipDefaultDataFolder && path.basename(applicationDir).toLowerCase() === "application") {
			const candidate = path.join(path.dirname(applicationDir), "Data");
			try {
				await fs.mkdir(candidate, { recursive: true });
				return await stateFor(candidate);
			} catch {
				return { status: "problem", path: candidate, problem: "not-writable" };
			}
		}
		return { status: "none" };
	}
	const result = await inspectFolder(dataFolder);
	if (result.kind === "ok") {
		root = dataFolder;
		watchFolder(dataFolder);
		return { status: "ready", path: dataFolder };
	}
	root = null;
	if (result.kind === "problem") {
		return { status: "problem", path: dataFolder, problem: result.problem };
	}
	// The marker was removed from a folder we remembered: ask again, never recreate silently.
	return { status: "problem", path: dataFolder, problem: "damaged-marker" };
}

// ── IPC security and registration ──
function trustedSender(event: IpcMainInvokeEvent): boolean {
	const url = event.senderFrame?.url ?? "";
	return url.startsWith(`${ORIGIN}/`) || (!!DEV_URL && url.startsWith(DEV_URL));
}

function handle<T>(
	channel: string,
	fn: (...args: any[]) => Promise<T> | T, // eslint-disable-line @typescript-eslint/no-explicit-any
) {
	ipcMain.handle(channel, (event, ...args) => {
		if (!trustedSender(event)) throw new Error("Untrusted caller");
		return fn(...args);
	});
}

function needRoot(): string {
	if (!root) throw new Error("No data folder is set");
	return root;
}

function registerIpc() {
	// Folder management
	handle("folder:getState", currentState);

	handle("folder:choose", async () => {
		let picked: string | undefined = testPick;
		if (!picked) {
			const options: Electron.OpenDialogOptions = {
				title: "Choose your DTDTasks folder",
				properties: ["openDirectory", "createDirectory"],
			};
			const result = mainWindow
				? await dialog.showOpenDialog(mainWindow, options)
				: await dialog.showOpenDialog(options);
			picked = result.canceled ? undefined : result.filePaths[0];
		}
		if (!picked) return currentState();
		return stateFor(picked);
	});

	handle("folder:confirm", async () => {
		if (!pending) return currentState();
		const candidate = pending;
		const result = await inspectFolder(candidate);
		if (result.kind === "problem") {
			return { status: "problem", path: candidate, problem: result.problem };
		}
		await prepareFolder(candidate);
		return acceptFolder(candidate);
	});

	handle("folder:retry", currentState);

	handle("folder:forget", async () => {
		folderWatcher?.close();
		folderWatcher = null;
		root = null;
		pending = null;
		await writeConfig(configDir(), { skipDefaultDataFolder: true });
		return { status: "none" } satisfies FolderState;
	});

	// Data folder filesystem operations
	handle("fs:readText", (rel: string) => readText(needRoot(), rel));
	handle("fs:writeText", (rel: string, content: string) =>
		writeText(needRoot(), rel, String(content)),
	);
	handle("fs:readBinary", (rel: string) => readBinary(needRoot(), rel));
	handle("fs:writeBinary", (rel: string, base64: string) =>
		writeBinary(needRoot(), rel, String(base64)),
	);
	handle("fs:list", (rel: string) => listDir(needRoot(), rel));
	handle("fs:mkdir", (rel: string) => makeDir(needRoot(), rel));
	handle("fs:rename", (from: string, to: string) => renamePath(needRoot(), from, to));
	handle("fs:trash", (rel: string) =>
		trashPath(needRoot(), rel, (absolute) => shell.trashItem(absolute)),
	);

	// Shell operations
	// Exports are written straight into the data folder (no Save dialog): Exports/, QR/, Finance/ or Boards/.
	// `replace` overwrites a same-named file (regenerated PDFs); otherwise a taken name becomes "name (2).ext".
	handle("shell:saveFile", async (name: string, base64: string, folder?: string, replace?: boolean) => {
		const dataRoot = needRoot();
		const fileName = [...path.basename(String(name))].map((c) => (c.charCodeAt(0) < 32 || '<>:"/|?*\\'.includes(c) ? "_" : c)).join("") || "export";
		const sub = folder === "QR" || folder === "Finance" || folder === "Boards" ? folder : "Exports";
		const dir = testSaveDir ?? (await folderToOpen(dataRoot, sub));
		if (testSaveDir) await fs.mkdir(dir, { recursive: true });
		const ext = path.extname(fileName);
		const stem = fileName.slice(0, fileName.length - ext.length);
		let target = path.join(dir, fileName);
		for (let n = 2; !replace && (await fs.stat(target).then(() => true, () => false)); n++) {
			target = path.join(dir, `${stem} (${n})${ext}`);
		}
		await atomicWrite(target, Buffer.from(String(base64), "base64"));
		return target;
	});
	handle("shell:openFolder", async (rel: string) => {
		const target = await folderToOpen(needRoot(), String(rel ?? ""));
		const error = await shell.openPath(target);
		if (error) throw new Error(error);
	});
}

// ── Application lifecycle ──
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
	app.quit();
} else {
	app.on("second-instance", () => {
		if (mainWindow) {
			if (mainWindow.isMinimized()) mainWindow.restore();
			mainWindow.focus();
		}
	});
	void app.whenReady().then(() => {
		Menu.setApplicationMenu(null);
		registerProtocol();
		registerIpc();
		mainWindow = createWindow(() => {
			mainWindow = null;
		});
	});
	app.on("window-all-closed", () => app.quit());
}
