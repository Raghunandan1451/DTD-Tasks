import { useDispatch, useSelector, useStore } from "react-redux";
import { AppDispatch, RootState } from "@src/lib/store/store";
import { useState } from "react";
import ExpenseSummary from "@src/features/finance/ExpenseSummary";
import TitleWithButton from "@src/components/shared/title_with_button/TitleWithButton";
import { ExpenseSections } from "@src/features/finance/ExpenseSections";
import { ViewMode } from "@src/features/finance/type";
import {
	selectExpenses,
	selectExpensesLoaded,
	selectCalculatedBalance,
	selectTotalAllExpenses,
} from "@src/lib/store/selectors/expenseSelectors";
import {
	selectBudgetCategories,
	selectBudgetPlansByMonth,
	selectCurrentBalance,
	selectFinance,
	selectFinanceLoaded,
	selectManualOverride,
	selectRecurring,
	selectSalary,
	selectSalaryHistory,
} from "@src/lib/store/selectors/financeSelectors";
import { handleFinanceExport } from "@src/lib/utils/downloadHandler";
import useNotifications from "@src/lib/hooks/useNotifications";
import NotificationCenter from "@src/components/ui/toast/NotificationCenter";
import type { FinanceExportReportScope } from "@src/lib/utils/downloadHandler";
import { useFinanceHydration } from "@src/features/finance/hooks/useFinanceHydration";
import { useSavingsSnapshots } from "@src/features/finance/budget_planning/hooks/useSavingsSnapshots";
import { useFinanceUploadHandler } from "@src/features/finance/hooks/useFinanceUploadHandler";
import DownloadOptionsModal from "@src/features/finance/components/DownloadOptionsModal";
import { setBudgetPlanForMonth } from "@src/lib/store/slices/financeSlice";
import { useExpensesRefreshOnFocus } from "@src/features/desktop/useExpensesRefreshOnFocus";

const ExpenseTracker = () => {
	const dispatch = useDispatch<AppDispatch>();
	const { notifications, showNotification } = useNotifications();

	const store = useStore<RootState>();

	// useSavingsSnapshots reconciles against most of the finance slice
	const finance = useSelector(selectFinance);
	const expenses = useSelector(selectExpenses);
	const expensesLoaded = useSelector(selectExpensesLoaded);
	const salary = useSelector(selectSalary);
	const salaryHistory = useSelector(selectSalaryHistory);
	const recurring = useSelector(selectRecurring);
	const currentBalance = useSelector(selectCurrentBalance);
	const budgetCategories = useSelector(selectBudgetCategories);
	const budgetPlansByMonth = useSelector(selectBudgetPlansByMonth);

	const calculatedBalance = useSelector(selectCalculatedBalance);
	const totalAllExpenses = useSelector(selectTotalAllExpenses);

	const financeLoaded = useSelector(selectFinanceLoaded);
	const manualOverride = useSelector(selectManualOverride);
	const [chosenView, setViewMode] = useState<ViewMode>("list");
	// Salary and balance come first: until they are set, only Overview opens.
	const setupDone =
		(salary?.amount ?? 0) > 0 && (manualOverride || currentBalance !== 0);
	const locked = financeLoaded && !setupDone;
	const viewMode: ViewMode = locked ? "salary" : chosenView;
	const [showDownloadOptions, setShowDownloadOptions] = useState(false);
	const [isExportingReports, setIsExportingReports] = useState(false);

	useFinanceHydration();
	useExpensesRefreshOnFocus(Boolean(window.desktop));
	useSavingsSnapshots({ finance, expenses, expensesLoaded });
	const handleUpload = useFinanceUploadHandler();

	const handleDownloadSelection = async (
		reportScope: FinanceExportReportScope,
	) => {
		setIsExportingReports(true);
		try {
			await handleFinanceExport(
				finance,
				store.getState().expenses,
				undefined,
				undefined,
				showNotification,
				reportScope,
			);
			setShowDownloadOptions(false);
		} finally {
			setIsExportingReports(false);
		}
	};

	return (
		<>
			<TitleWithButton
				heading="Expense Tracker"
				buttonText={window.desktop ? "Save" : "Download"}
				onDownload={() => setShowDownloadOptions(true)}
				onUploadFiles={handleUpload}
				showUpload={!window.desktop}
				showNotification={showNotification}
			/>
			<ExpenseSummary
				balance={calculatedBalance}
				expenses={totalAllExpenses}
				viewMode={viewMode}
				onChangeView={setViewMode}
				locked={locked}
			/>
			<ExpenseSections
				viewMode={viewMode}
				allExpenses={expenses}
				budgetCategories={budgetCategories}
				budgetPlansByMonth={budgetPlansByMonth}
				onBudgetPlanChange={(month, categories) =>
					dispatch(setBudgetPlanForMonth({ month, categories }))
				}
				currentBalance={currentBalance}
				balance={calculatedBalance}
				monthlyIncome={salary?.amount ?? 0}
				salaryHistory={salaryHistory}
				recurring={recurring}
				showNotification={showNotification}
			/>
			{showDownloadOptions && (
				<DownloadOptionsModal
					isExporting={isExportingReports}
					onSelect={handleDownloadSelection}
					onCancel={() => setShowDownloadOptions(false)}
				/>
			)}
			<NotificationCenter notifications={notifications} />
		</>
	);
};

export default ExpenseTracker;
