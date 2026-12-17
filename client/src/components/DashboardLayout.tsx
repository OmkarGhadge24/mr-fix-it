import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, LogOut } from "lucide-react";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { useAuth } from "../hooks/useAuth";
import { ApiError, apiRequest } from "../lib/api";

const links = {
  CUSTOMER: [
    { to: "/customer", label: "Overview", end: true },
    { to: "/customer/bookings", label: "My bookings" },
    { to: "/customer/addresses", label: "Service addresses" },
    { to: "/customer/profile", label: "My profile" },
  ],
  TECHNICIAN: [
    { to: "/technician", label: "Overview", end: true },
    { to: "/technician/bookings", label: "Service requests" },
    { to: "/technician/profile", label: "Professional profile" },
    { to: "/technician/services", label: "Services & coverage" },
    { to: "/technician/availability", label: "Weekly availability" },
  ],
  ADMIN: [
    { to: "/admin", label: "Overview", end: true },
    { to: "/admin/review-queue", label: "Listing review" },
    { to: "/admin/categories", label: "Categories" },
    { to: "/admin/users", label: "Users" },
    { to: "/admin/bookings", label: "Bookings" },
    { to: "/admin/moderation", label: "Reviews & reports" },
  ],
};

export function DashboardLayout() {
  const { data } = useAuth();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const logout = useMutation({
    mutationFn: () => apiRequest("/auth/logout", { method: "POST" }),
    onSuccess: async () => {
      await queryClient.cancelQueries();
      queryClient.clear();
      navigate("/sign-in", { replace: true });
    },
  });
  const user = data?.user;
  if (!user) return null;

  const title = user.role === "ADMIN" ? "Platform administration" : user.role === "TECHNICIAN" ? "Technician workspace" : "Customer workspace";
  const roleLinks = links[user.role];

  return (
    <>
      <a className="skip-link" href="#main-content">Skip to main content</a>
      <div className="dashboard-shell">
      <aside className="dashboard-rail">
        <NavLink to="/" className="dashboard-brand"><span>MR FIX IT</span><ArrowLeft size={15} /></NavLink>
        <div className="dashboard-user">
          <span className="dashboard-user-mark">{user.name.slice(0, 1).toUpperCase()}</span>
          <div><strong>{user.name}</strong><span>{user.role.toLowerCase()}</span></div>
        </div>
        <nav className="dashboard-nav" aria-label={`${title} navigation`}>
          {roleLinks.map((link) => (
            <NavLink key={link.to} to={link.to} end={link.end}>
              {link.label}
            </NavLink>
          ))}
        </nav>
        <button className="logout-button" onClick={() => logout.mutate()} disabled={logout.isPending}>
          <LogOut size={16} aria-hidden="true" /> {logout.isPending ? "Signing out…" : "Sign out"}
        </button>
        {logout.isError && (
          <p className="logout-error" role="alert">
            {logout.error instanceof ApiError ? logout.error.message : "Could not sign out. Please try again."}
          </p>
        )}
      </aside>
      <main id="main-content" className="dashboard-main">
        <header className="dashboard-topline">
          <p>{title}</p>
          <span>All times shown in UTC</span>
        </header>
        <Outlet />
      </main>
      </div>
    </>
  );
}
