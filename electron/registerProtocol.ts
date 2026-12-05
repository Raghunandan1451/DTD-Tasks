import { promises as fs } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { net, protocol } from "electron";

export const SCHEME = "app";
export const HOST = "dtdtasks";
export const ORIGIN = `${SCHEME}://${HOST}`;

const DIST = path.join(__dirname, "..", "dist-desktop");

/** Serve the built app from app://dtdtasks/, falling back to index.html for routes. */
export function registerProtocol(): void {
	protocol.handle(SCHEME, async (request) => {
		const url = new URL(request.url);
		if (url.host !== HOST) return new Response("Not found", { status: 404 });
		const requested = decodeURIComponent(url.pathname).replace(/^\/+/, "");
		const candidate = path.resolve(DIST, requested || "index.html");
		const inside = path.relative(DIST, candidate);
		let file = path.join(DIST, "index.html");
		if (inside && !inside.startsWith("..") && !path.isAbsolute(inside)) {
			try {
				if ((await fs.stat(candidate)).isFile()) file = candidate;
			} catch {
				/* a route like /notes: serve the app shell */
			}
		}
		return net.fetch(pathToFileURL(file).toString());
	});
}
