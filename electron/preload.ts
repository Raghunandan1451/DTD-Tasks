/**
 * contextBridge: Safely expose APIs from the main process to the renderer process in Electron.
 * ipcRenderer: Allows the renderer process to communicate with the main process asynchronously.
 * DesktopApi: Type definition for the API exposed to the renderer process.
 */
import { contextBridge, ipcRenderer } from "electron";
import type { DesktopApi } from "@src/lib/desktop/types";

const invoke = <T>(channel: string, ...args: unknown[]) =>
	ipcRenderer.invoke(channel, ...args) as Promise<T>;

const beforeCloseHandlers = new Set<() => Promise<void> | void>();

// Always answer, even when no page code registered a handler, so closing never waits.
ipcRenderer.on("desktop:before-close", async () => {
	try {
		await Promise.all([...beforeCloseHandlers].map((handler) => handler()));
	} catch {
		/* closing matters more than a failed save report */
	} finally {
		ipcRenderer.send("desktop:flushed");
	}
});

/**
 * window.desktop.folder.choose() - Opens the native folder dialog. The page never supplies a path.
 * window.desktop.fs.readText(rel) - Reads a text file relative to the data folder. Returns null if missing.
 * window.desktop.shel.saveFile(name, base64, folder, replace) -
 * 	Writes an export straight into the data folder (Exports/ by default, or QR/, Finance/, Boards/),
 * 	with no Save dialog. A taken name becomes "name (2).ext" unless `replace` is set.
 * 	Resolves to the saved path.
 */
const api: DesktopApi = {
	folder: {
		getState: () => invoke("folder:getState"),
		choose: () => invoke("folder:choose"),
		confirm: () => invoke("folder:confirm"),
		retry: () => invoke("folder:retry"),
		forget: () => invoke("folder:forget"),
	},
	fs: {
		readText: (rel) => invoke("fs:readText", rel),
		writeText: (rel, content) => invoke("fs:writeText", rel, content),
		readBinary: (rel) => invoke("fs:readBinary", rel),
		writeBinary: (rel, base64) => invoke("fs:writeBinary", rel, base64),
		list: (rel) => invoke("fs:list", rel),
		mkdir: (rel) => invoke("fs:mkdir", rel),
		rename: (from, to) => invoke("fs:rename", from, to),
		trash: (rel) => invoke("fs:trash", rel),
	},
	shell: {
		openFolder: (rel) => invoke("shell:openFolder", rel),
		saveFile: (name, base64, folder, replace) =>
			invoke("shell:saveFile", name, base64, folder, replace),
	},
	onBeforeClose(handler) {
		beforeCloseHandlers.add(handler);
		return () => {
			beforeCloseHandlers.delete(handler);
		};
	},
	onFolderChanged(handler) {
		const listener = () => handler();
		ipcRenderer.on("folder:changed", listener);
		return () => ipcRenderer.removeListener("folder:changed", listener);
	},
};

contextBridge.exposeInMainWorld("desktop", api);
