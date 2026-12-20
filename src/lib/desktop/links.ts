const LATEST_RELEASE_API =
	"https://api.github.com/repos/Raghunandan1451/DTD-Tasks/releases/latest";

export interface ReleaseAsset {
	name: string;
	browser_download_url: string;
}

type BrowserInfo = Pick<Navigator, "userAgent"> & { userAgentData?: unknown };
type DesktopPlatform = "windows" | "mac" | "linux" | null;

export function desktopPlatform(nav: BrowserInfo = navigator): DesktopPlatform {
	const data = nav.userAgentData as { platform?: string; mobile?: boolean } | undefined;
	const ua = nav.userAgent;
	if (data?.mobile || /android|iphone|ipad|ipod/i.test(ua)) return null;
	const platform = `${data?.platform ?? ""} ${ua}`;
	if (/windows/i.test(platform)) return "windows";
	if (/mac/i.test(platform)) return "mac";
	if (/linux|x11/i.test(platform)) return "linux";
	return null;
}

/** Which installer file suits this computer, or null when we can't be sure. */
export async function pickInstaller(
	assets: ReleaseAsset[],
	nav: BrowserInfo = navigator,
): Promise<ReleaseAsset | null> {
	const platform = desktopPlatform(nav);
	const find = (test: (name: string) => boolean) =>
		assets.find((a) => test(a.name.toLowerCase())) ?? null;

	if (platform === "windows") return find((n) => n.endsWith(".exe"));
	if (platform === "linux") return find((n) => n.endsWith(".appimage"));
	if (platform === "mac") {
		// Only Chromium can tell Apple chips from Intel; otherwise let the person choose.
		const data = nav.userAgentData as
			| { getHighEntropyValues?: (hints: string[]) => Promise<{ architecture?: string }> }
			| undefined;
		let arch: string | undefined;
		try {
			arch = (await data?.getHighEntropyValues?.(["architecture"]))?.architecture;
		} catch {
			arch = undefined;
		}
		if (arch !== "arm" && arch !== "arm64" && arch !== "x86" && arch !== "x64") return null;
		const want = arch === "arm" || arch === "arm64" ? "arm64" : "x64";
		return find((n) => n.endsWith(".dmg") && n.includes(want));
	}
	return null;
}

/** Retrieve installers for the latest published release. */
export async function getDesktopInstallers(): Promise<ReleaseAsset[]> {
	const response = await fetch(LATEST_RELEASE_API, {
		headers: { Accept: "application/vnd.github+json" },
	});
	if (!response.ok) throw new Error("Could not load downloads");
	const release = (await response.json()) as { assets?: ReleaseAsset[] };
	return (release.assets ?? []).filter((asset) =>
		/\.(exe|dmg|appimage|deb)$/i.test(asset.name) && typeof asset.browser_download_url === "string",
	);
}
