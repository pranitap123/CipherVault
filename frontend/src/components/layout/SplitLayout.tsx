import { type ReactNode } from "react";
import { Link } from "react-router-dom";
import { TileField } from "../seal/TileField";
import { type Palette } from "../seal/tiles";
import { Wordmark } from "../Wordmark";

/** A form beside a wall of tiles. On phones the wall becomes a strip on top. */
export function SplitLayout({ palette, art, title, subtitle, children }: {
  palette: Palette;
  /** Replaces the wall. */
  art?: ReactNode;
  title: string;
  subtitle?: string;
  children: ReactNode;
}) {
  return (
    <div className="flex min-h-screen flex-col lg:flex-row-reverse">
      <div className="relative h-32 shrink-0 overflow-hidden sm:h-44 lg:h-auto lg:w-[52%]">
        {art ?? (
          <>
            <TileField columns={6} rows={7} palette={palette} className="absolute inset-0 hidden h-full w-full lg:block" />
            <TileField columns={12} rows={4} palette={palette} className="absolute inset-0 h-full w-full lg:hidden" />
            <p className="absolute bottom-0 left-0 hidden max-w-sm bg-cipher p-6 text-cipher-ink lg:block">
              Every file gets a seal made of tiles like these. Change one byte of the file, and its seal no longer matches.
            </p>
          </>
        )}
      </div>
      <div className="flex flex-1 flex-col px-5 sm:px-10">
        <header className="py-6">
          <Link to="/" className="focusable inline-block rounded-sm" aria-label="CipherVault home"><Wordmark /></Link>
        </header>
        <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center pb-24 pt-6">
          <h1 className="display text-4xl sm:text-5xl">{title}</h1>
          {subtitle && <p className="mt-3 text-lg text-ink-muted">{subtitle}</p>}
          <div className="mt-8">{children}</div>
        </main>
      </div>
    </div>
  );
}
