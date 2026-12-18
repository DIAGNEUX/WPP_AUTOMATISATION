import { NavLink } from "react-router-dom";
import type { PropsWithChildren } from "react";

export function AppLayout({ children }: PropsWithChildren) {
  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar-inner">
          <NavLink to="/" className="brand-link">
            <h1 className="brand-title">Atlas Tools</h1>
          </NavLink>
          <nav className="top-nav">
            <NavLink to="/minicorner" className={({ isActive }) => `nav-item${isActive ? " active" : ""}`}>
              <span className="nav-label">MiniCorner</span>
            </NavLink>
            <NavLink to="/rajafolies" className={({ isActive }) => `nav-item${isActive ? " active" : ""}`}>
              <span className="nav-label">Rajafolies</span>
            </NavLink>
            <NavLink to="/hypercat" className={({ isActive }) => `nav-item${isActive ? " active" : ""}`}>
              <span className="nav-label">Hypercat</span>
            </NavLink>
            <NavLink to="/bonsplans" className={({ isActive }) => `nav-item${isActive ? " active" : ""}`}>
              <span className="nav-label">Bons Plans</span>
            </NavLink>
          </nav>
        </div>
      </header>

      <main className="workspace">{children}</main>
    </div>
  );
}
