import { afterEach, describe, expect, it, vi } from "vitest";
import { act, render } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { useNotesRefreshOnFocus } from "@src/features/desktop/useNotesRefreshOnFocus";

const mocks = vi.hoisted(() => ({
	refresh: vi.fn(),
	flush: vi.fn(),
}));

vi.mock("@src/lib/storage", () => ({
	getNotesStore: () => ({ refresh: mocks.refresh }),
}));

vi.mock("@src/lib/utils/persistMiddleware", () => ({
	flushPendingSaves: mocks.flush,
	persistMiddleware: () => (next: (action: unknown) => unknown) => (action: unknown) => next(action),
}));

const RefreshNotes = () => {
	useNotesRefreshOnFocus(true, vi.fn());
	return null;
};

afterEach(() => {
	vi.useRealTimers();
	vi.clearAllMocks();
});

describe("useNotesRefreshOnFocus", () => {
	it("checks again while the desktop app stays open", async () => {
		vi.useFakeTimers();
		mocks.refresh.mockResolvedValue(null);
		render(<RefreshNotes />);

		await act(async () => {
			await Promise.resolve();
			await Promise.resolve();
		});
		expect(mocks.refresh).toHaveBeenCalledTimes(1);
		await act(async () => {
			await vi.advanceTimersByTimeAsync(1000);
		});

		expect(mocks.flush).toHaveBeenCalledTimes(2);
		expect(mocks.refresh).toHaveBeenCalledTimes(2);
	});
});
