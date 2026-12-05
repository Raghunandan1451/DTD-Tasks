import { useEffect } from "react";
import store from "@src/lib/store/store";
import { setExpenses } from "@src/lib/store/slices/expensesSlice";
import { setFinanceState } from "@src/lib/store/slices/financeSlice";
import { getFinanceStore } from "@src/lib/storage";
import { flushPendingSaves } from "@src/lib/utils/persistMiddleware";

const EXTERNAL_FINANCE_CHECK_MS = 1000;

/** Desktop only. Reloads finance and expenses from folder files on focus and periodically. */
export const useExpensesRefreshOnFocus = (enabled: boolean): void => {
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
				if (store.getState().expenses === beforeExpenses) {
					store.dispatch(setExpenses(expenses?.expenses ?? []));
				}
			} catch {
				/* a failed look is harmless; the next focus tries again */
			} finally {
				running = false;
			}
		};
		window.addEventListener("focus", check);
		const interval = window.setInterval(check, EXTERNAL_FINANCE_CHECK_MS);
		void check();
		return () => {
			window.removeEventListener("focus", check);
			window.clearInterval(interval);
		};
	}, [enabled]);
};
