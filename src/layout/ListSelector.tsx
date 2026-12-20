import React, { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import {
	Download,
	Home as HomeIcon,
	Network,
	NotebookPen,
	PanelLeftClose,
	PanelLeftOpen,
	QrCode,
	Wallet,
	type LucideIcon,
} from "lucide-react";
import ThemeToggle from "@src/components/shared/theme_toggler/ThemeToggle";
import ChangeFolderButton from "@src/features/desktop/ChangeFolderButton";
import { desktopPlatform, getDesktopInstallers, pickInstaller, type ReleaseAsset } from "@src/lib/desktop/links";
import { useNavCollapsed } from "@src/lib/hooks/useNavCollapsed";
import Button from "@src/components/ui/button/Button";

export interface NavItem {
	id: string; // route segment
	name: string;
	icon: LucideIcon;
	description: string;
	mobileReady?: boolean;
	group?: string; // reserved for grouping later
}

const navigationData: NavItem[] = [
	{
		id: "home",
		name: "Home",
		icon: HomeIcon,
		description: "Activity & Journal",
		mobileReady: true,
	},
	{
		id: "expenses",
		name: "Expenses",
		icon: Wallet,
		description: "Track spending & budgets",
		mobileReady: false,
	},
	{
		id: "qrgen",
		name: "QR Code",
		icon: QrCode,
		description: "Create QR codes",
		mobileReady: true,
	},
	{
		id: "notes",
		name: "Notes",
		icon: NotebookPen,
		description: "Write & export notes",
		mobileReady: true,
	},
	{
		id: "boards",
		name: "Boards",
		icon: Network,
		description: "Trees, graphs & grids",
		mobileReady: true,
	},
];

/** "home" is the index route; every other id is its route segment. */
const toPath = (id: string): string => (id === "home" ? "/" : `/${id}`);

const DesktopOnlyBadge: React.FC = () => (
	<span className="nav-badge">Desktop only</span>
);

const ListSelector: React.FC = () => {
	const location = useLocation();
	const [isOpen, setIsOpen] = useState(false);
	const [installers, setInstallers] = useState<ReleaseAsset[] | null>(null);
	const [downloadError, setDownloadError] = useState("");
	const [loadingDownload, setLoadingDownload] = useState(false);
	const platform = desktopPlatform();
	const { collapsed, toggle: toggleCollapsed } = useNavCollapsed();

	const downloadDesktop = async () => {
		setLoadingDownload(true);
		setDownloadError("");
		setInstallers(null);
		try {
			const assets = await getDesktopInstallers();
			if (!assets.length) throw new Error("No installers are available yet.");
			const installer = await pickInstaller(assets);
			if (installer) window.location.assign(installer.browser_download_url);
			else if (platform === "mac") {
				const macInstallers = assets.filter((asset) => /\.dmg$/i.test(asset.name));
				if (macInstallers.length) setInstallers(macInstallers);
				else setDownloadError("A Mac installer is not available in the latest release.");
			} else setDownloadError("An installer for this computer is not available in the latest release.");
		} catch {
			setDownloadError("Could not load downloads. Please try again.");
		} finally {
			setLoadingDownload(false);
		}
	};

	const isActive = (
		currentPath: { pathname: string },
		targetPath: string,
	): boolean => {
		return currentPath.pathname === targetPath;
	};

	const toggleMenu = () => setIsOpen(!isOpen);
	const closeMenu = () => setIsOpen(false);

	return (
		<>
			{/* Mobile Header - Minimal */}
			<div className="md:hidden fixed top-0 left-0 right-0 z-50 bg-white/80 dark:bg-gray-900/80 backdrop-blur-md border-b border-gray-200 dark:border-gray-700">
				<div className="flex justify-between items-center px-4 py-3">
					{/* Hamburger Button */}
					<Button
						onClick={toggleMenu}
						className="p-2 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
						aria-label="Toggle menu"
					>
						<svg
							className="w-6 h-6 text-gray-800 dark:text-gray-200"
							fill="none"
							stroke="currentColor"
							viewBox="0 0 24 24"
						>
							{isOpen ? (
								<path
									strokeLinecap="round"
									strokeLinejoin="round"
									strokeWidth={2}
									d="M6 18L18 6M6 6l12 12"
								/>
							) : (
								<path
									strokeLinecap="round"
									strokeLinejoin="round"
									strokeWidth={2}
									d="M4 6h16M4 12h16M4 18h16"
								/>
							)}
						</svg>
					</Button>

					{/* Logo/Brand */}
					<h1 className="text-lg font-bold text-gray-800 dark:text-gray-200">
						DTD Tasks
					</h1>

					{/* Theme Toggle */}
					<ThemeToggle />
				</div>
			</div>

			{/* Mobile Overlay */}
			{isOpen && (
				<div
					className="md:hidden fixed inset-0 bg-black/50 z-40 backdrop-blur-sm"
					onClick={closeMenu}
				/>
			)}

			{/* Mobile Slide-out Menu */}
			<nav
				className={`md:hidden fixed top-0 left-0 bottom-0 w-64 z-50 bg-white/95 dark:bg-gray-900/95 backdrop-blur-md border-r border-gray-200 dark:border-gray-700 transform transition-transform duration-300 ease-in-out ${
					isOpen ? "translate-x-0" : "-translate-x-full"
				}`}
			>
				<div className="flex flex-col h-full">
					{/* Logo/Brand */}
					<div className="flex items-center justify-between px-4 py-4 border-b border-gray-200 dark:border-gray-700">
						<h2 className="text-xl font-bold text-gray-800 dark:text-gray-200">
							DTD Tasks
						</h2>
						<Button
							onClick={closeMenu}
							className="p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800"
						>
							<svg
								className="w-5 h-5 text-gray-600 dark:text-gray-400"
								fill="none"
								stroke="currentColor"
								viewBox="0 0 24 24"
							>
								<path
									strokeLinecap="round"
									strokeLinejoin="round"
									strokeWidth={2}
									d="M6 18L18 6M6 6l12 12"
								/>
							</svg>
						</Button>
					</div>

					{/* Navigation Links */}
					<div className="flex-1 overflow-y-auto py-4 px-2">
						{navigationData.map(
							({
								id,
								name,
								description,
								mobileReady,
								icon: Icon,
							}) => (
								<Link
									key={id}
									to={toPath(id)}
									onClick={closeMenu}
									className={`flex flex-col gap-1 px-3 py-3 rounded-lg text-sm transition-colors mb-2 ${
										isActive(location, toPath(id))
											? "bg-cyan-500/20 text-cyan-600 dark:text-cyan-400"
											: "text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800"
									}`}
								>
									<span className="flex items-center gap-2 font-semibold">
										<Icon
											className="h-4 w-4 shrink-0"
											aria-hidden
										/>
										{name}
										{mobileReady === false && (
											<DesktopOnlyBadge />
										)}
									</span>
									<span className="text-xs text-gray-500 dark:text-gray-400 font-normal">
										{description}
									</span>
								</Link>
							),
						)}
					</div>
					{window.desktop && (
						<div className="border-t border-gray-200 px-2 py-3 dark:border-gray-700">
							<ChangeFolderButton />
						</div>
					)}
				</div>
			</nav>

			{/* Desktop Navigation: full list, or an icon rail when collapsed */}
			<nav
				aria-label="Main"
				className={`hidden md:flex glass-nav scrollbar-hide ${collapsed ? "collapsed" : ""}`}
			>
				<div
					className={`flex items-center px-2 ${
						collapsed ? "flex-col gap-2" : "justify-between"
					}`}
				>
					{!collapsed && (
						<h2 className="whitespace-nowrap text-lg font-semibold text-gray-800 dark:text-gray-200">
							DTD Tasks
						</h2>
					)}
					<div
						className={`flex items-center gap-1 ${collapsed ? "flex-col" : ""}`}
					>
						<ThemeToggle />
						<Button
							type="button"
							onClick={toggleCollapsed}
							aria-expanded={!collapsed}
							aria-label={
								collapsed
									? "Expand navigation"
									: "Collapse navigation"
							}
							title={
								collapsed
									? "Expand navigation"
									: "Collapse navigation"
							}
							className="rounded-lg p-1.5 text-gray-700 hover:bg-white/20 dark:text-gray-200 dark:hover:bg-white/10"
						>
							{collapsed ? (
								<PanelLeftOpen className="h-5 w-5" />
							) : (
								<PanelLeftClose className="h-5 w-5" />
							)}
						</Button>
					</div>
				</div>
				<div className="flex flex-col gap-1">
					{navigationData.map(
						({ id, name, mobileReady, icon: Icon }) => (
							<Link
								key={id}
								to={toPath(id)}
								title={collapsed ? name : undefined}
								aria-label={collapsed ? name : undefined}
								className={`${
									isActive(location, toPath(id))
										? "active"
										: ""
								} glass-link flex items-center gap-2 ${
									collapsed
										? "justify-center"
										: "justify-between"
								}`}
							>
								{collapsed ? (
									<Icon className="h-5 w-5" aria-hidden />
								) : (
									<>
										<span className="flex items-center gap-2">
											<Icon
												className="h-4 w-4 shrink-0"
												aria-hidden
											/>
											{name}
										</span>
										{mobileReady === false && (
											<DesktopOnlyBadge />
										)}
									</>
								)}
							</Link>
						),
					)}
				</div>
				{window.desktop && (
					<div className="mt-auto border-t border-white/20 px-1 pt-3 dark:border-white/10">
						<ChangeFolderButton collapsed={collapsed} />
					</div>
				)}
				{!window.desktop && (
					<div className="mt-auto border-t border-white/20 px-1 pt-3 dark:border-white/10">
						<Button
							type="button"
							onClick={() => void downloadDesktop()}
							disabled={loadingDownload || !platform}
							title={platform ? "Download the desktop app" : "Desktop downloads are available on Windows, Mac, and Linux computers"}
							aria-label="Download the desktop app"
							className={`flex items-center gap-2 rounded-lg border border-cyan-500/40 bg-cyan-500/10 px-2 py-1.5 text-sm font-medium text-cyan-700 hover:bg-cyan-500/20 dark:text-cyan-300 ${
								collapsed ? "justify-center" : ""
							}`}
						>
							<Download
								className="h-4 w-4 shrink-0"
								aria-hidden
							/>
							{!collapsed && (
								<span className="whitespace-nowrap">
									Get desktop app
								</span>
							)}
						</Button>
						{downloadError && <p role="alert" className="mt-2 text-sm text-red-500">{downloadError}</p>}
						{installers && (
							<div className="mt-2 space-y-1 text-sm" aria-label="Choose a desktop installer">
								<p>Choose your installer:</p>
								{installers.map((asset) => (
									<a key={asset.name} href={asset.browser_download_url} className="block break-all text-cyan-600 hover:underline dark:text-cyan-300">{asset.name}</a>
								))}
							</div>
						)}
					</div>
				)}
			</nav>
		</>
	);
};

export default ListSelector;
