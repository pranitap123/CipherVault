import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { API_URL } from "../api/session";
import { Wordmark } from "../components/Wordmark";
import { Seal } from "../components/seal/Seal";
import { TileField } from "../components/seal/TileField";
import { PALETTES } from "../components/seal/tiles";
import { Button } from "../components/ui";
import { useAuth } from "../context/AuthContext";
import { CipherDemo } from "../features/landing/CipherDemo";
import { useSlow } from "../lib/useSlow";

const REPO = "https://github.com/pranitap123/CipherVault";
const source = (path: string) => `${REPO}/blob/main/${path}`;
const API_DOCS = `${API_URL}/api-docs`;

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
const ROLES = [
  {
    role: "member",
    title: "Member",
    can: ["Upload, organize and share files", "Bring files back from the trash", "See their own activity"],
    style: "bg-block-mustard text-cipher",
    palette: PALETTES[4],
  },
  {
    role: "admin",
    title: "Admin",
    can: ["Everything a member can", "See and delete other people's files", "Change roles and search the full audit log"],
    style: "bg-block-blue text-block-cream",
    palette: PALETTES[2],
  },
] as const;

const WRAP = "mx-auto max-w-6xl px-5 sm:px-8";
const LIGHT_LINK = "focusable rounded-sm underline underline-offset-4";

export function LandingPage() {
  const { user } = useAuth();
  return (
    <>
      <div className="bg-cipher text-cipher-ink">
        <header className={`${WRAP} flex items-center justify-between gap-4 py-6`}>
          <Wordmark />
          <nav className="flex items-center gap-5 text-[15px] sm:gap-7">
            <a href={REPO} className="focusable rounded-sm text-cipher-muted hover:text-cipher-ink">Source</a>
            <Link to={user ? "/app" : "/login"} className="focusable rounded-sm font-medium hover:text-block-mustard">
              {user ? "Open your files" : "Sign in"}
            </Link>
          </nav>
        </header>
        <section className={`${WRAP} grid gap-12 pb-16 pt-8 lg:grid-cols-[1fr_1.05fr] lg:items-center lg:gap-14 lg:pb-24 lg:pt-14`}>
          <div>
            <h1 className="display text-[2.9rem] sm:text-7xl">Change one byte and the file won't open.</h1>
            <p className="mt-6 max-w-md text-lg leading-relaxed text-cipher-muted">
              CipherVault encrypts your documents and gives each one a seal. If anyone alters a file in storage, its seal
              stops matching and you find out.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-4">
              <a href="#demo" className="focusable rounded bg-block-mustard px-5 py-3 font-medium text-cipher hover:bg-block-cream">
                Look around the demo
              </a>
              <Link to="/register" className={`${LIGHT_LINK} font-medium`}>Create an account</Link>
            </div>
          </div>
          <div>
            <CipherDemo />
            <p className="mt-3 text-sm text-cipher-muted">
              Real encryption, running in your browser. Nothing you type is sent anywhere.
            </p>
          </div>
        </section>
        <TileField columns={24} rows={2} palette={PALETTES[0]} className="h-28 w-full sm:h-auto" />
      </div>

      <main>
        <section className={`${WRAP} py-20 lg:py-28`}>
          <h2 className="display max-w-3xl text-4xl sm:text-5xl">Every file looks like itself</h2>
          <p className="mt-5 max-w-2xl text-lg leading-relaxed text-ink-muted">
            Encrypting a file produces a 16-byte tag that proves nothing was changed. CipherVault draws it: one byte, one
            tile. Upload the same file twice and you still get two different seals.
          </p>
          <img
            src="/app.webp"
            width={2400}
            height={1360}
            alt="The files page, with each file shown as its seal and one open in the details panel"
            className="mt-12 h-auto w-full rounded-md border border-line"
          />
        </section>

        <Demo />
        <Steps />

        <section className={`${WRAP} py-20 lg:py-28`}>
          <div className="grid gap-10 lg:grid-cols-[1fr_1.7fr] lg:gap-16">
            <div>
              <h2 className="display text-4xl sm:text-5xl">How it's built</h2>
              <p className="mt-5 text-lg leading-relaxed text-ink-muted">
                TypeScript, Express, PostgreSQL, Redis and React. Each decision links to the code behind it.
              </p>
              <ul className="mt-6 space-y-2">
                <li><a href={source("docs/ARCHITECTURE.md")} className="link">Architecture notes</a></li>
                <li><a href={API_DOCS} className="link">API documentation</a></li>
                <li><a href={source("docs/RUNBOOK.md")} className="link">Runbook</a></li>
              </ul>
            </div>
            <dl className="divide-y divide-line-strong border-y border-line-strong">
              {DECISIONS.map(([title, body, path]) => (
                <div key={title} className="grid gap-1 py-6 sm:grid-cols-[11rem_1fr] sm:gap-6">
                  <dt className="font-display text-lg font-bold">{title}</dt>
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

      <footer className="bg-cipher text-cipher-ink">
        <TileField columns={24} rows={1} palette={PALETTES[3]} className="h-14 w-full sm:h-auto" />
        <div className={`${WRAP} flex flex-wrap items-end justify-between gap-x-8 gap-y-4 py-12`}>
          <p className="text-lg">
            Designed and built by <a href="https://portfolio-site-chi-plum.vercel.app/" className={LIGHT_LINK}>Pranita Panchal</a>
          </p>
          <a href="https://github.com/pranitap123" className={LIGHT_LINK}>GitHub</a>
        </div>
      </footer>
    </>
  );
}

const SAVED = "8f21437af40f38d4bd35961a878ac80d";
const NOW = "3dc99955dc567459e084bca61871c82f";

function Steps() {
  const steps = [
    {
      title: "Check",
      body: "The file's contents decide its type, not its name. Only PDF, PNG and JPEG get through.",
      style: "bg-block-pink",
      art: (
        <div className="font-mono text-2xl font-medium leading-snug sm:text-3xl">
          <p>25 50 44 46 2d</p>
          <p className="opacity-60">%PDF-</p>
        </div>
      ),
    },
    {
      title: "Encrypt",
      body: "A new random key encrypts the file with AES-256-GCM. No two files share a key.",
      style: "bg-block-mint",
      art: <TileField columns={10} rows={3} palette={PALETTES[5]} className="w-full" />,
    },
    {
      title: "Lock the key",
      body: "That key is encrypted under a master key, so neither the database nor the storage can open a file alone.",
      style: "bg-block-mustard",
      art: (
        <svg viewBox="0 0 80 30" className="h-full" aria-hidden>
          <path fill="#12291e" fillRule="evenodd" d="M15 0a15 15 0 0 1 14.1 10H80v10h-5v10H65V20h-5v7H50v-7H29.1A15 15 0 1 1 15 0Zm0 10a5 5 0 1 0 0 10 5 5 0 0 0 0-10Z" />
        </svg>
      ),
    },
    {
      title: "Verify",
      body: "Every download is checked against its seal first. A file that was altered is refused and raises an alert.",
      style: "bg-block-cream",
      art: (
        <div className="flex h-full items-center gap-4">
          <Seal tag={SAVED} palette={PALETTES[3]} className="h-full" />
          <span className="font-display text-5xl font-bold">≠</span>
          <Seal tag={NOW} palette={PALETTES[3]} className="h-full" />
        </div>
      ),
    },
  ];
  return (
    <section className="text-cipher">
      <h2 className="sr-only">What happens to a file</h2>
      <ol className="grid md:grid-cols-2">
        {steps.map(({ title, body, style, art }) => (
          <li key={title} className={`group px-5 py-12 sm:px-12 lg:py-16 ${style}`}>
            <div className="mx-auto max-w-lg">
              <div className="flex h-32 items-center overflow-hidden sm:h-40">{art}</div>
              <h3 className="display mt-8 text-3xl sm:text-4xl">{title}</h3>
              <p className="mt-3 max-w-md text-lg leading-relaxed">{body}</p>
            </div>
          </li>
        ))}
      </ol>
      <div className="bg-cipher py-10 text-cipher-ink">
        <p className={`${WRAP} text-lg leading-relaxed`}>
          This is encryption at rest, not end to end: the server can open your files in order to send them to you.{" "}
          <a href={source("SECURITY.md")} className={LIGHT_LINK}>What it does and doesn't protect against</a>
        </p>
      </div>
    </section>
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
    <section id="demo" className={`${WRAP} scroll-mt-10 pb-20 lg:pb-28`}>
      <h2 className="display text-4xl sm:text-5xl">Try it from both sides</h2>
      <p className="mt-5 max-w-2xl text-lg leading-relaxed text-ink-muted">
        Two demo accounts, no sign-up. The server checks the role on every request, so opening an admin address as a
        member gets you nowhere. Other visitors share these accounts, so don't upload anything private.
      </p>
      <div className="mt-10 grid gap-5 md:grid-cols-2">
        {ROLES.map(({ role, title, can, style, palette }) => (
          <div key={role} className={`flex flex-col overflow-hidden rounded-md ${style}`}>
            <TileField columns={8} rows={2} palette={palette} className="w-full" />
            <div className="flex flex-1 flex-col p-6 sm:p-8">
              <h3 className="display text-3xl">{title}</h3>
              <ul className="mb-8 mt-4 space-y-1.5 text-lg">
                {can.map((ability) => <li key={ability}>{ability}</li>)}
              </ul>
              <Button
                className="mt-auto w-fit !bg-cipher !px-5 !py-3 !text-cipher-ink enabled:hover:!bg-cipher-raised"
                onClick={() => open(role)}
                loading={opening === role}
                disabled={opening !== null}
              >
                Open as {role}
              </Button>
            </div>
          </div>
        ))}
      </div>
      <div aria-live="polite" className="mt-4 text-[15px]">
        {slow && <p className="text-ink-muted">The server is waking up. This can take up to a minute.</p>}
        {error && <p className="text-danger">{error}</p>}
      </div>
    </section>
  );
}
