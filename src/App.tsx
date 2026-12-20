import { RouterProvider, createBrowserRouter } from "react-router-dom";
import { FC, lazy } from "react";

// decides UI route page layout, includes routing.
import Layout from "@src/layout/Layout";
// pages for routing, lazy loading applied for performance.
import Home from "@src/features/home";
const QRGenerator = lazy(() => import("@src/features/qr_generator"));
const FileManager = lazy(() => import("@src/features/markdown"));
const ExpenseTracker = lazy(() => import("@src/features/finance"));
const NodesPage = lazy(() => import("@src/features/nodes"));
// Theme provider is added to switch in dark and light mode as theme context to the app.
import { ThemeProvider } from "@src/lib/context/ThemeContext";
// HOC(High order component) to wrap components with Suspense for lazy loading.
import withSuspense from "@src/lib/hoc/withSuspense";
// createBrowserRouter is used to create a router instance and api path for the app.
const router = createBrowserRouter([
	{
		path: "/",
		element: <Layout />, // Layout contains Navbar and Outlet
		children: [
			{ path: "/", element: <Home /> },
			{ path: "/qrgen", element: withSuspense(QRGenerator) },
			{ path: "/notes", element: withSuspense(FileManager) },
			{ path: "/expenses", element: withSuspense(ExpenseTracker) },
			{ path: "/boards", element: withSuspense(NodesPage) },
		],
	},
]);

const App: FC = () => {
	return (
		<ThemeProvider>
			<RouterProvider router={router} />
		</ThemeProvider>
	);
};

export default App;
