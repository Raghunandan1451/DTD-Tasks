import { BrowserWindow, app, ipcMain, shell } from "electron";
import path from "node:path";
import { ORIGIN } from "@shell/registerProtocol";

export const DEV_URL = app.isPackaged ? undefined : process.env.DTDTASKS_DEV_URL;
const FLUSH_TIMEOUT_MS = 4000;

export function createWindow(onClosed?: () => void): BrowserWindow {
	const win = new BrowserWindow({
		width: 1280,
		height: 820,
		minWidth: 360,
		minHeight: 480,
		show: false,
		backgroundColor: "#111827",
		webPreferences: {
			preload: path.join(__dirname, "preload.cjs"),
			contextIsolation: true,
			nodeIntegration: false,
			sandbox: true,
		},
	});
	win.once("ready-to-show", () => win.show());

	// Only the app itself may be shown here; links go to the real browser.
	win.webContents.on("will-navigate", (event, target) => {
		if (target.startsWith(`${ORIGIN}/`) || (DEV_URL && target.startsWith(DEV_URL))) return;
		event.preventDefault();
		if (/^https?:\/\//i.test(target)) void shell.openExternal(target);
	});
	win.webContents.setWindowOpenHandler(({ url }) => {
		if (/^https?:\/\//i.test(url)) void shell.openExternal(url);
		return { action: "deny" };
	});

	// Let the page save everything before the window goes away.
	let flushed = false;
	win.on("close", (event) => {
		if (flushed) return;
		event.preventDefault();
		let done = false;
		const finish = () => {
			if (done) return;
			done = true;
			ipcMain.removeListener("desktop:flushed", onFlushed);
			flushed = true;
			win.close();
		};
		const onFlushed = (e: Electron.IpcMainEvent) => {
			if (e.sender === win.webContents) finish();
		};
		ipcMain.on("desktop:flushed", onFlushed);
		setTimeout(finish, FLUSH_TIMEOUT_MS);
		win.webContents.send("desktop:before-close");
	});
	win.on("closed", () => {
		onClosed?.();
	});

	void win.loadURL(DEV_URL ?? `${ORIGIN}/`);
	return win;
}
