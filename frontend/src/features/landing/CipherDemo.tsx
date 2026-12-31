import { useEffect, useState } from "react";
import { Seal } from "../../components/seal/Seal";
import { PALETTES } from "../../components/seal/tiles";

// The same scheme as backend/src/services/encryption.service.ts, run in the
// browser: a random key encrypts the text and produces a 16-byte tag.

interface Sealed {
  key: CryptoKey;
  iv: Uint8Array<ArrayBuffer>;
  /** Ciphertext, then the 16-byte tag. */
  bytes: Uint8Array<ArrayBuffer>;
  plain: Uint8Array<ArrayBuffer>;
}

const TAG_BYTES = 16;
const AES = { name: "AES-GCM", length: 256 };
const randomIv = () => crypto.getRandomValues(new Uint8Array(12));
const hex = (byte: number) => byte.toString(16).padStart(2, "0");

const toHex = (bytes: Uint8Array) => Array.from(bytes, hex).join("");

async function encrypt(plain: Uint8Array<ArrayBuffer>, key: CryptoKey, iv: Uint8Array<ArrayBuffer>) {
  return new Uint8Array(await crypto.subtle.encrypt({ name: AES.name, iv }, key, plain));
}

async function seal(text: string): Promise<Sealed> {
  const key = await crypto.subtle.generateKey(AES, false, ["encrypt", "decrypt"]);
  const iv = randomIv();
  const plain = new TextEncoder().encode(text);
  return { key, iv, plain, bytes: await encrypt(plain, key, iv) };
}

/**
 * The tag that would be right for altered bytes. GCM encrypts by XOR, so a
 * changed ciphertext byte is the same change to the text; encrypting that text
 * again under the same key and IV gives those bytes and their true tag. Only
 * safe here, in a demo with a throwaway key: never reuse an IV for real data.
 */
async function tagFor({ key, iv, plain, bytes }: Sealed, stored: Uint8Array) {
  const changed = plain.map((byte, i) => byte ^ bytes[i] ^ stored[i]);
  return (await encrypt(changed, key, iv)).slice(-TAG_BYTES);
}

export function CipherDemo() {
  const [text, setText] = useState("Passport X4471902, expires 2031");
  const [sealed, setSealed] = useState<Sealed | null>(null);
  const [altered, setAltered] = useState<Set<number>>(new Set());
  const [seals, setSeals] = useState<{ saved: string; now: string } | null>(null);
  // null means decryption refused.
  const [opened, setOpened] = useState<string | null>("");

  useEffect(() => {
    if (!crypto.subtle) return; // browsers only offer it over HTTPS and on localhost
    let current = true;
    void seal(text).then((next) => {
      if (!current) return;
      setSealed(next);
      setAltered(new Set());
    });
    return () => { current = false; };
  }, [text]);

  useEffect(() => {
    if (!sealed) return;
    let current = true;
    const stored = sealed.bytes.map((byte, i) => (altered.has(i) ? byte ^ 1 : byte));
    crypto.subtle.decrypt({ name: AES.name, iv: sealed.iv }, sealed.key, stored).then(
      (plain) => { if (current) setOpened(new TextDecoder().decode(plain)); },
      () => { if (current) setOpened(null); }
    );
    void tagFor(sealed, stored).then((now) => {
      if (current) setSeals({ saved: toHex(stored.slice(-TAG_BYTES)), now: toHex(now) });
    });
    return () => { current = false; };
  }, [sealed, altered]);

  const toggle = (index: number) =>
    setAltered((prev) => {
      const next = new Set(prev);
      if (!next.delete(index)) next.add(index);
      return next;
    });
  const tagStart = (sealed?.bytes.length ?? 0) - TAG_BYTES;

  return (
    <div className="rounded-md border border-cipher-line bg-[#0d2017] p-5 text-cipher-ink sm:p-7">
      <label className="block">
        <span className="text-sm text-cipher-muted">Type something private</span>
        <input
          value={text}
          maxLength={48}
          onChange={(e) => setText(e.target.value)}
          className="mt-2 w-full rounded border border-cipher-line bg-cipher-raised px-3 py-2.5 text-base text-cipher-ink outline-none focus-visible:border-cipher-ink"
        />
      </label>

      <div className="mt-6 flex items-baseline justify-between gap-4 text-sm text-cipher-muted">
        <span id="stored-bytes">What gets stored. Click any byte to alter it.</span>
        {altered.size > 0 && (
          <button
            type="button"
            onClick={() => setAltered(new Set())}
            className="shrink-0 rounded-sm text-cipher-ink underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-cipher-ink"
          >
            Put it back
          </button>
        )}
      </div>
      <div
        role="group"
        aria-labelledby="stored-bytes"
        className="mt-2 grid min-h-[8.5rem] grid-cols-[repeat(auto-fill,minmax(2rem,1fr))] content-start gap-0.5 font-mono text-[15px] sm:min-h-[7.4rem]"
      >
        {sealed && Array.from(sealed.bytes, (original, i) => {
          const changed = altered.has(i);
          const byte = hex(changed ? original ^ 1 : original);
          const inTag = i >= tagStart;
          return (
            <button
              key={i}
              type="button"
              onClick={() => toggle(i)}
              aria-pressed={changed}
              aria-label={`Byte ${i + 1}${inTag ? ", part of the tag" : ""}: ${byte}`}
              className={`h-7 rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-cipher-ink ${
                changed
                  ? "bg-cipher-altered font-medium text-cipher"
                  : `hover:bg-cipher-line ${inTag ? "text-cipher-muted" : ""}`
              }`}
            >
              {byte}
            </button>
          );
        })}
      </div>

      <div className="mt-6 grid grid-cols-2 gap-5 border-t border-cipher-line pt-6 sm:grid-cols-[8.5rem_8.5rem_1fr]">
        <figure>
          <Seal tag={seals?.saved ?? null} palette={PALETTES[0]} animate className="w-full" />
          <figcaption className="mt-2 text-sm text-cipher-muted">Saved seal</figcaption>
        </figure>
        <figure>
          <Seal tag={seals?.now ?? null} palette={PALETTES[0]} animate className="w-full" />
          <figcaption className="mt-2 text-sm text-cipher-muted">Seal now</figcaption>
        </figure>
        <div className="col-span-2 min-w-0 sm:col-span-1" aria-live="polite">
          <p className="text-sm text-cipher-muted">What you get back</p>
          <p className={`mt-1 min-h-[4.2rem] break-words text-lg leading-snug ${opened === null ? "text-cipher-altered" : ""}`}>
            {opened ?? "Refused. The seals don't match, so it won't open."}
          </p>
        </div>
      </div>
    </div>
  );
}
