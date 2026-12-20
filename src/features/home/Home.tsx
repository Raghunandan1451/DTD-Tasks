import React, { useCallback, useState } from "react";
import NotificationCenter from "@src/components/ui/toast/NotificationCenter";
import useNotifications from "@src/lib/hooks/useNotifications";
// Hook responsible to handle downalod of selected item in a zip file.
import { useHomeDownload } from "@src/features/home/lib/useHomeDownload";
import { SECTIONS } from "@src/features/home/lib/types";
// Components for the home page.
import DownloadMenu from "@src/features/home/components/DownloadMenu";
import ProgressBar from "@src/features/home/components/ProgressBar";
import LegacyEventsNotice from "@src/features/home/components/LegacyEventsNotice";
import OpenFolderButton from "@src/features/desktop/OpenFolderButton";
import ImportBackup from "@src/features/desktop/ImportBackup";
import Timeline from "@src/features/home/components/timeline/Timeline";
import { useHomeRefreshOnFocus } from "@src/features/desktop/useHomeRefreshOnFocus";

const Home: React.FC = () => {
	const { notifications, showNotification } = useNotifications();
	// Reload the feed after imports or external changes without remounting it.
	const [feedVersion, setFeedVersion] = useState(0);
	const refreshHome = useCallback(
		() => setFeedVersion((value) => value + 1),
		[],
	);
	useHomeRefreshOnFocus(Boolean(window.desktop), refreshHome);

	const {
		isDownloading,
		downloadProgress,
		selected,
		isDataLoaded,
		stats,
		toggleSection,
		handleDownloadSelected,
		getButtonText,
		setSelected,
		refreshTimelineCount,
	} = useHomeDownload(showNotification);

	return (
		<div className="flex h-full min-h-0 flex-col overflow-hidden">
			<div className="frosted-panel relative z-20 shrink-0 flex-row flex-wrap items-center gap-x-2 gap-y-1">
				<div>
					<h1 className="panel-title text-xl md:text-4xl">HOME</h1>
					<p className="text-xs md:text-sm text-gray-500 dark:text-gray-400">
						Activity &amp; Journal
					</p>
				</div>
				<div className="flex items-center gap-2">
					{window.desktop && (
						<OpenFolderButton showNotification={showNotification} />
					)}
					<ImportBackup
						onImported={() => {
							refreshTimelineCount();
							setFeedVersion((value) => value + 1);
						}}
					/>
					{!window.desktop && (
						<DownloadMenu
							selected={selected}
							isDataLoaded={isDataLoaded}
							stats={stats}
							isDownloading={isDownloading}
							buttonText={getButtonText()}
							onToggle={toggleSection}
							onSelectAll={() => setSelected(new Set(SECTIONS))}
							onDeselectAll={() => setSelected(new Set())}
							onDownload={handleDownloadSelected}
						/>
					)}
				</div>
			</div>

			<div className="shrink-0 px-2 pt-2 empty:hidden">
				<LegacyEventsNotice showNotification={showNotification} />
			</div>

			{isDownloading && (
				<div className="flex shrink-0 justify-center px-2 pt-4">
					<ProgressBar progress={downloadProgress} />
				</div>
			)}

			<Timeline refreshVersion={feedVersion} showNotification={showNotification} />

			<NotificationCenter notifications={notifications} />
		</div>
	);
};

export default Home;
