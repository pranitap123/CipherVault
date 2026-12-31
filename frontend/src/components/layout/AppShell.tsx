import { type ReactNode } from "react";
import { Link, NavLink, useNavigate } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { VerifyEmailBanner } from "../../features/auth/VerifyEmailBanner";
import { Button, useToast } from "../ui";
import { Wordmark } from "../Wordmark";

export function AppShell({ children }: { children: ReactNode }) {
  const { user, logout } = useAuth();
  const { push } = useToast();
  const navigate = useNavigate();

  const nav = [
    { to: "/app", label: "Home" },
    { to: "/app/files", label: "Files" },
    { to: "/app/settings", label: "Settings" },
    ...(user?.role === "ADMIN" ? [{ to: "/app/admin", label: "Admin" }] : []),
  ];

  const signOut = async () => {
    const error = await logout();
    if (error) push({ kind: "error", text: error });
    else navigate("/login");
  };

  return (
    <>
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-10 px-5 sm:px-8">
          <Link to="/app" className="focusable flex items-center rounded-sm py-4" aria-label="CipherVault home"><Wordmark /></Link>
          <nav aria-label="Main" className="order-last -mx-3 flex w-[calc(100%+1.5rem)] sm:order-none sm:mx-0 sm:w-auto">
            {nav.map(({ to, label }) => (
              <NavLink
                key={to}
                to={to}
                end={to === "/app"}
                className={({ isActive }) =>
                  `focusable -mb-px border-b-2 px-3 pb-3 pt-2 text-[15px] sm:py-[1.15rem] ${
                    isActive ? "border-accent font-medium" : "border-transparent text-ink-muted hover:text-ink"
                  }`
                }
              >
                {label}
              </NavLink>
            ))}
          </nav>
          <div className="ml-auto flex min-w-0 items-center gap-2">
            <span className="hidden max-w-[16rem] truncate text-sm text-ink-muted md:block">{user?.email}</span>
            <Button variant="ghost" className="-mr-4" onClick={signOut}>Sign out</Button>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-5 py-10 sm:px-8">
        <VerifyEmailBanner />
        {children}
      </main>
    </>
  );
}
