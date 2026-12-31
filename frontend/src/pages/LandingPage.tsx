import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { API_URL } from "../api/session";
import { Wordmark } from "../components/Wordmark";
import { Button } from "../components/ui";
import { useAuth } from "../context/AuthContext";
import { CipherDemo } from "../features/landing/CipherDemo";
import { useSlow } from "../lib/useSlow";

const REPO = "https://github.com/pranitap123/CipherVault";
const source = (path: string) => `${REPO}/blob/main/${path}`;
const API_DOCS = `${API_URL}/api-docs`;

const STEPS = [
  ["Check", "The file's contents decide its type, not its name. Only PDF, PNG and JPEG get through."],
  ["Encrypt", "A new random key encrypts the file with AES-256-GCM. No two files share a key."],
  ["Lock the key", "That key is encrypted under a master key, so neither the database nor the storage can open a file alone."],
  ["Verify", "Every download is checked against its tag first. A file that was altered is refused and raises an alert."],
];

const DECISIONS = [
  ["Stolen sessions", "Refresh tokens work once. If a used one comes back, the whole session ends.", "backend/src/auth/sessionService.ts"],
  ["Key rotation", "Changing the master key re-encrypts the small keys, not the files, and needs no downtime.", "backend/src/services/keyRotation.ts"],
  ["Background work", "Email and deletion run on a queue with retries. If Redis is down, the job runs in the API.", "backend/src/queue/queue.ts"],
  ["Long lists", "Pages are found by position in an index, so page 500 loads as fast as page 1.", "backend/src/utils/pagination.ts"],
  ["Tracing", "One trace follows a request through the queue to the worker and its queries.", "backend/src/instrumentation.ts"],
  ["Tests", "The backend tests use real PostgreSQL and Redis. Browser tests drive the production images.", "e2e/tests"],
] as const;

const ACCOUNTS = {
  member: { email: "demo@ciphervault.dev", password: "DemoPass123!" },
  admin: { email: "admin@ciphervault.dev", password: "ChangeMe123!" },
};
const ABILITIES: [string, boolean, boolean][] = [
  ["Upload, organize and share files", true, true],
  ["See their own activity", true, true],
  ["See and delete other people's files", false, true],
  ["Change someone's role", false, true],
  ["Search the full audit log", false, true],
];

export function LandingPage() {
  const { user } = useAuth();
  return (
    <div className="mx-auto max-w-6xl px-5 sm:px-8">
      <header className="flex items-center justify-between gap-4 py-6">
        <Wordmark />
        <nav className="flex items-center gap-5 text-[15px] sm:gap-7">
          <a href={REPO} className="focusable rounded-sm text-ink-muted hover:text-ink">Source</a>
          <Link to={user ? "/app" : "/login"} className="focusable rounded-sm font-medium hover:text-accent">
            {user ? "Open your files" : "Sign in"}
          </Link>
        </nav>
      </header>

      <main>
        <section className="grid gap-10 pb-20 pt-10 lg:grid-cols-[1fr_1.1fr] lg:gap-16 lg:pb-28 lg:pt-20">
          <div>
            <h1 className="text-[2.6rem] font-semibold leading-[1.05] tracking-tight sm:text-6xl">
              Change one byte and the file won't open.
            </h1>
            <p className="mt-6 max-w-md text-lg leading-relaxed text-ink-muted">
              CipherVault stores your documents encrypted, each with its own key, and checks them every time they're
              opened. If anything was altered in storage, you find out.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-4">
              <a href="#demo" className="focusable rounded bg-accent px-5 py-3 font-medium text-accent-on hover:bg-accent-hover">
                Look around the demo
              </a>
              <Link to="/register" className="link font-medium">Create an account</Link>
            </div>
          </div>
          <div>
            <CipherDemo />
            <p className="mt-3 text-sm text-ink-faint">
              Real encryption, running in your browser. Nothing you type is sent anywhere.
            </p>
          </div>
        </section>

        <img
          src="/app.webp"
          width={2400}
          height={1360}
          alt="The CipherVault file list, with one document open in the details panel"
          className="h-auto w-full rounded-md border border-line"
        />

        <Demo />

        <section className="border-t border-line py-16 lg:py-20">
          <h2 className="text-3xl font-semibold tracking-tight">What happens to a file</h2>
          <ol className="mt-10 grid gap-x-8 gap-y-8 sm:grid-cols-2 lg:grid-cols-4">
            {STEPS.map(([title, body]) => (
              <li key={title}>
                <h3 className="text-lg font-semibold">{title}</h3>
                <p className="mt-2 leading-relaxed text-ink-muted">{body}</p>
              </li>
            ))}
          </ol>
          <p className="mt-10 max-w-2xl leading-relaxed text-ink-muted">
            This is encryption at rest, not end to end: the server can open your files in order to send them to you.{" "}
            <a href={source("SECURITY.md")} className="link">What it does and doesn't protect against</a>
          </p>
        </section>

        <section className="border-t border-line py-16 lg:py-20">
          <div className="grid gap-10 lg:grid-cols-[1fr_2fr] lg:gap-16">
            <div>
              <h2 className="text-3xl font-semibold tracking-tight">How it's built</h2>
              <p className="mt-4 leading-relaxed text-ink-muted">
                TypeScript, Express, PostgreSQL, Redis and React. Each decision links to the code behind it.
              </p>
              <ul className="mt-6 space-y-2">
                <li><a href={source("docs/ARCHITECTURE.md")} className="link">Architecture notes</a></li>
                <li><a href={API_DOCS} className="link">API documentation</a></li>
                <li><a href={source("docs/RUNBOOK.md")} className="link">Runbook</a></li>
              </ul>
            </div>
            <dl className="divide-y divide-line border-y border-line">
              {DECISIONS.map(([title, body, path]) => (
                <div key={title} className="grid gap-1 py-5 sm:grid-cols-[10rem_1fr] sm:gap-6">
                  <dt className="font-semibold">{title}</dt>
                  <dd className="leading-relaxed text-ink-muted">
                    {body}{" "}
                    <a href={source(path)} className="link whitespace-nowrap font-mono text-sm">{path.split("/").at(-1)}</a>
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        </section>
      </main>

      <footer className="flex flex-wrap justify-between gap-x-8 gap-y-3 border-t border-line py-8 text-[15px] text-ink-muted">
        <p>Designed and built by <a href="https://portfolio-site-chi-plum.vercel.app/" className="link">Pranita Panchal</a></p>
        <a href="https://github.com/pranitap123" className="link">GitHub</a>
      </footer>
    </div>
  );
}

function Demo() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [opening, setOpening] = useState<keyof typeof ACCOUNTS | null>(null);
  const [error, setError] = useState<string | null>(null);
  const slow = useSlow(opening !== null);

  const open = async (role: keyof typeof ACCOUNTS) => {
    setError(null);
    setOpening(role);
    const outcome = await login(ACCOUNTS[role].email, ACCOUNTS[role].password);
    setOpening(null);
    if ("user" in outcome) navigate("/app");
    else setError("error" in outcome ? outcome.error : "The demo account isn't available right now.");
  };

  return (
    <section id="demo" className="scroll-mt-6 py-16 lg:py-20">
      <h2 className="text-3xl font-semibold tracking-tight">Try it from both sides</h2>
      <p className="mt-4 max-w-2xl leading-relaxed text-ink-muted">
        Two demo accounts, no sign-up. The server checks the role on every request, so opening an admin address as a
        member gets you nowhere. Other visitors share these accounts, so don't upload anything private.
      </p>
      <div className="mt-8">
        <table className="w-full text-left">
          <thead>
            <tr className="border-b border-line-strong">
              <td className="w-[52%] sm:w-1/2" />
              <th scope="col" className="py-3 font-semibold">Member</th>
              <th scope="col" className="py-3 font-semibold">Admin</th>
            </tr>
          </thead>
          <tbody>
            {ABILITIES.map(([ability, member, admin]) => (
              <tr key={ability} className="border-b border-line">
                <th scope="row" className="py-3 pr-4 font-normal">{ability}</th>
                <td className={member ? "" : "text-ink-faint"}>{member ? "Yes" : "No"}</td>
                <td className={admin ? "" : "text-ink-faint"}>{admin ? "Yes" : "No"}</td>
              </tr>
            ))}
            <tr>
              <td />
              {(["member", "admin"] as const).map((role) => (
                <td key={role} className="pr-2 pt-5">
                  <Button aria-label={`Open as ${role}`} className="px-3 sm:px-4" onClick={() => open(role)} loading={opening === role} disabled={opening !== null}>
                    <span><span className="hidden sm:inline">Open as </span><span className="capitalize sm:normal-case">{role}</span></span>
                  </Button>
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>
      <div aria-live="polite" className="mt-4 text-[15px]">
        {slow && <p className="text-ink-muted">The server is waking up. This can take up to a minute.</p>}
        {error && <p className="text-danger">{error}</p>}
      </div>
    </section>
  );
}
