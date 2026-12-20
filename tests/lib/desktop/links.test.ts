import { afterEach, describe, expect, it, vi } from "vitest";
import { desktopPlatform, getDesktopInstallers, pickInstaller } from "@src/lib/desktop/links";

afterEach(() => vi.unstubAllGlobals());

const asset = (name: string) => ({ name, browser_download_url: `https://x/${name}` });
const assets = [
	asset("DTDTasks-Setup-2.1.0.exe"),
	asset("DTDTasks-2.1.0-arm64.dmg"),
	asset("DTDTasks-2.1.0-x64.dmg"),
	asset("DTDTasks-2.1.0-x64.AppImage"),
	asset("DTDTasks-2.1.0-x64.deb"),
];

describe("pickInstaller", () => {
	it("picks the exe on Windows and the AppImage on Linux", async () => {
		expect((await pickInstaller(assets, { userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64)" }))?.name).toBe("DTDTasks-Setup-2.1.0.exe");
		expect((await pickInstaller(assets, { userAgent: "Mozilla/5.0 (X11; Linux x86_64)" }))?.name).toBe("DTDTasks-2.1.0-x64.AppImage");
	});

	it("picks the Mac build by chip, and gives up when the chip is unknown", async () => {
		const mac = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)";
		const withArch = (architecture: string) => ({
			userAgent: mac,
			userAgentData: { getHighEntropyValues: async () => ({ architecture }) },
		});
		expect((await pickInstaller(assets, withArch("arm")))?.name).toBe("DTDTasks-2.1.0-arm64.dmg");
		expect((await pickInstaller(assets, withArch("x86")))?.name).toBe("DTDTasks-2.1.0-x64.dmg");
		expect(await pickInstaller(assets, { userAgent: mac })).toBeNull();
		expect(await pickInstaller(assets, withArch("unknown"))).toBeNull();
	});

	it("gives up on phones", async () => {
		expect(await pickInstaller(assets, { userAgent: "Mozilla/5.0 (Linux; Android 14)" })).toBeNull();
	});

	it("uses browser platform information when the user agent is reduced", async () => {
		const nav = { userAgent: "Mozilla/5.0", userAgentData: { platform: "Windows", mobile: false } };
		expect(desktopPlatform(nav)).toBe("windows");
		expect((await pickInstaller(assets, nav))?.name).toBe("DTDTasks-Setup-2.1.0.exe");
		expect(await pickInstaller(assets.filter((a) => !a.name.endsWith(".exe")), nav)).toBeNull();
	});
});

describe("getDesktopInstallers", () => {
	it("returns downloadable installers from the latest release", async () => {
		vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => ({ assets: [...assets, asset("latest.yml")] }) }));
		expect(await getDesktopInstallers()).toEqual(assets);
	});

	it("reports an unavailable release instead of navigating to GitHub", async () => {
		vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false }));
		await expect(getDesktopInstallers()).rejects.toThrow();
	});
});
