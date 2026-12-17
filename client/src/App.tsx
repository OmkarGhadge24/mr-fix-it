import { createBrowserRouter, Link, Navigate, Outlet, RouterProvider, useLocation, useRouteError } from "react-router-dom";
import { DashboardLayout } from "./components/DashboardLayout";
import { ErrorState, LoadingState } from "./components/Feedback";
import { useAuth } from "./hooks/useAuth";
import { ApiError } from "./lib/api";
import { AdminBookingsPage, AdminCategoriesPage, AdminHomePage, AdminModerationPage, AdminReviewQueuePage, AdminUsersPage } from "./pages/AdminPages";
import { AuthPage } from "./pages/AuthPage";
import { BookingDetailPage } from "./pages/BookingDetailPage";
import { CustomerAddressesPage, CustomerBookingsPage, CustomerHomePage, CustomerProfilePage } from "./pages/CustomerPages";
import { HomePage } from "./pages/HomePage";
import { SearchPage } from "./pages/SearchPage";
import { TechnicianProfilePage } from "./pages/TechnicianProfilePage";
import { TechnicianAvailabilityPage, TechnicianBookingsPage, TechnicianHomePage, TechnicianProfileSettingsPage, TechnicianServicesPage } from "./pages/TechnicianPages";

function RequireRole({ role }: { role: "CUSTOMER" | "TECHNICIAN" | "ADMIN" }) {
  const auth = useAuth();
  const location = useLocation();

  if (auth.isLoading) return <main id="main-content" className="content-page"><LoadingState label="Checking your session" /></main>;
  if (auth.isError) {
    if (auth.error instanceof ApiError && auth.error.status === 401) {
      return <Navigate to="/sign-in" replace state={{ from: location.pathname }} />;
    }
    return <main id="main-content" className="content-page"><ErrorState message={auth.error.message} /></main>;
  }
  if (!auth.data?.user) {
    return <Navigate to="/sign-in" replace state={{ from: location.pathname }} />;
  }
  if (auth.data.user.role !== role) {
    const destination = auth.data.user.role === "ADMIN" ? "/admin" : auth.data.user.role === "TECHNICIAN" ? "/technician" : "/customer";
    return <Navigate to={destination} replace />;
  }
  return <Outlet />;
}

function NotFoundPage() {
  const error = useRouteError();
  const routeError = error instanceof Error ? error.message : "";
  return (
    <main id="main-content" className="not-found-page">
      <section className="not-found-sheet" aria-labelledby="not-found-title">
        <h1 id="not-found-title" className="sr-only">404 - Page not found</h1>
        <div className="not-found-code" aria-hidden="true">404</div>
        <div className="not-found-logo" aria-hidden="true">
          <span>MR. FIX IT</span>
        </div>
        <div className="not-found-ascii not-found-ascii-top" aria-hidden="true">
          <pre>{`# $ % & * ? @
  + = ~ ^ ; :
    [ ] { } \\
  M R . F I X I T
    4 0 4
  R O U T E`}</pre>
        </div>
        <div className="not-found-ascii not-found-ascii-left" aria-hidden="true">
          <pre>{`! ? $ % # @
  & * + = ;
  [ ] { } \\
    M R . F I X
      I T
  4 0 4`}</pre>
        </div>
        <div className="not-found-ascii not-found-ascii-right" aria-hidden="true">
          <pre>{`% # $ @ ? *
  + = ; : ~
  [ ] { } \\
    4 0 4
  M R . F I X
      I T`}</pre>
        </div>
        <div className="not-found-actions">
          <Link className="button button-primary" to="/">Back to home</Link>
          <Link className="button button-outline" to="/sign-in">Sign in</Link>
        </div>
        {routeError && <span className="sr-only">{routeError}</span>}
      </section>
    </main>
  );
}

const router = createBrowserRouter([
  {
    element: <Outlet />,
    errorElement: <NotFoundPage />,
    children: [
      { path: "/", element: <HomePage /> },
      { path: "/search", element: <SearchPage /> },
      { path: "/technicians/:technicianId", element: <TechnicianProfilePage /> },
      { path: "/sign-in", element: <AuthPage mode="sign-in" /> },
      { path: "/register", element: <AuthPage mode="customer" /> },
      { path: "/register/technician", element: <AuthPage mode="technician" /> },
      {
        element: <RequireRole role="CUSTOMER" />,
        children: [{
          path: "/customer",
          element: <DashboardLayout />,
          children: [
            { index: true, element: <CustomerHomePage /> },
            { path: "bookings", element: <CustomerBookingsPage /> },
            { path: "bookings/:bookingId", element: <BookingDetailPage /> },
            { path: "addresses", element: <CustomerAddressesPage /> },
            { path: "profile", element: <CustomerProfilePage /> },
          ],
        }],
      },
      {
        element: <RequireRole role="TECHNICIAN" />,
        children: [{
          path: "/technician",
          element: <DashboardLayout />,
          children: [
            { index: true, element: <TechnicianHomePage /> },
            { path: "bookings", element: <TechnicianBookingsPage /> },
            { path: "bookings/:bookingId", element: <BookingDetailPage /> },
            { path: "profile", element: <TechnicianProfileSettingsPage /> },
            { path: "services", element: <TechnicianServicesPage /> },
            { path: "availability", element: <TechnicianAvailabilityPage /> },
          ],
        }],
      },
      {
        element: <RequireRole role="ADMIN" />,
        children: [{
          path: "/admin",
          element: <DashboardLayout />,
          children: [
            { index: true, element: <AdminHomePage /> },
            { path: "review-queue", element: <AdminReviewQueuePage /> },
            { path: "categories", element: <AdminCategoriesPage /> },
            { path: "users", element: <AdminUsersPage /> },
            { path: "bookings", element: <AdminBookingsPage /> },
            { path: "moderation", element: <AdminModerationPage /> },
          ],
        }],
      },
      { path: "*", element: <NotFoundPage /> },
    ],
  },
]);

export function App() {
  return <RouterProvider router={router} />;
}
