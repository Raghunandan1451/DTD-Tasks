import { useEffect } from "react";
import store from "@src/lib/store/store";
import { setExpenses } from "@src/lib/store/slices/expensesSlice";
import { setFinanceState } from "@src/lib/store/slices/financeSlice";
import { getFinanceStore, getStorage } from "@src/lib/storage";
import { flushPendingSaves } from "@src/lib/utils/persistMiddleware";

const EXTERNAL_HOME_CHECK_MS = 1000;

/** Desktop only. Re-reads timeline sources and reloads expenses from folder files. */
export const useHomeRefreshOnFocus = (
	enabled: boolean,
	refreshTimeline: () => void,
): void => {
	useEffect(() => {
		if (!enabled) return;
		let running = false;
		const check = async () => {
			if (running) return;
			running = true;
			try {
				await flushPendingSaves();
				const beforeFinance = store.getState().finance;
				const beforeExpenses = store.getState().expenses;
				const financeStore = getFinanceStore();
				const [finance, expenses] = await Promise.all([
					financeStore.loadFinance(),
					financeStore.loadExpenses(),
				]);
				if (store.getState().finance === beforeFinance && finance) {
					store.dispatch(setFinanceState(finance));
				}
				const nextExpenses = expenses?.expenses ?? [];
				if (store.getState().expenses === beforeExpenses &&
					(!beforeExpenses.loaded || JSON.stringify(beforeExpenses.expenses) !== JSON.stringify(nextExpenses))) {
					store.dispatch(setExpenses(nextExpenses));
				}

				const storage = getStorage();
				await Promise.all([
					storage.journal.refresh?.(),
					storage.activity.refresh?.(),
				]);
				refreshTimeline();
			} catch {
				/* a failed look is harmless; the next focus tries again */
			} finally {
				running = false;
			}
		};
		window.addEventListener("focus", check);
		const interval = window.setInterval(check, EXTERNAL_HOME_CHECK_MS);
		void check();
		return () => {
			window.removeEventListener("focus", check);
			window.clearInterval(interval);
		};
	}, [enabled, refreshTimeline]);
};
