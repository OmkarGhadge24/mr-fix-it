import { Menu, MoveUpRight, Scissors, X } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../hooks/useAuth";

export function SiteHeader() {
  const { data } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const user = data?.user;
  const home = user
    ? user.role === "ADMIN"
      ? "/admin"
      : user.role === "TECHNICIAN"
        ? "/technician"
        : "/customer"
    : "/sign-in";

  return (
    <>
      <a className="skip-link" href="#main-content">Skip to main content</a>
      <header className="site-header">
      <Link to="/" className="brand-lockup" aria-label="Mr Fix It home">
        <span className="brand-mark"><Scissors size={19} strokeWidth={2.2} aria-hidden="true" /></span>
        <span>MR FIX IT</span>
      </Link>
      <button
        className="mobile-menu-toggle"
        type="button"
        aria-expanded={menuOpen}
        aria-label={menuOpen ? "Close navigation" : "Open navigation"}
        onClick={() => setMenuOpen((open) => !open)}
      >
        {menuOpen ? <X size={21} /> : <Menu size={21} />}
      </button>
      <nav className={`site-nav${menuOpen ? " is-open" : ""}`} aria-label="Main navigation">
        <Link to="/search" onClick={() => setMenuOpen(false)}>Find a repair</Link>
        <a href="/#how-it-works" onClick={() => setMenuOpen(false)}>How it works</a>
        <Link to="/register/technician" onClick={() => setMenuOpen(false)}>For technicians</Link>
        {user ? (
          <Link className="header-account" to={home} onClick={() => setMenuOpen(false)}>
            My workspace <MoveUpRight size={14} aria-hidden="true" />
          </Link>
        ) : (
          <Link className="header-account" to="/sign-in" onClick={() => setMenuOpen(false)}>
            Sign in <MoveUpRight size={14} aria-hidden="true" />
          </Link>
        )}
      </nav>
      </header>
    </>
  );
}
