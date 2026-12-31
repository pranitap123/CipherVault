import { useEffect, useState } from "react";

// The same scheme as backend/src/services/encryption.service.ts, run in the
// browser: a random key encrypts the text, and a master key wraps that key.

interface Sealed {
  key: CryptoKey;
  iv: Uint8Array<ArrayBuffer>;
  /** Ciphertext, then the 16-byte tag. */
  bytes: Uint8Array<ArrayBuffer>;
  wrappedKey: Uint8Array;
}

const TAG_BYTES = 16;
const AES = { name: "AES-GCM", length: 256 };
const randomIv = () => crypto.getRandomValues(new Uint8Array(12));
const hex = (byte: number) => byte.toString(16).padStart(2, "0");

async function seal(text: string): Promise<Sealed> {
  const [key, masterKey] = await Promise.all([
    crypto.subtle.generateKey(AES, true, ["encrypt", "decrypt"]),
    crypto.subtle.generateKey(AES, false, ["wrapKey"]),
  ]);
  const iv = randomIv();
  const [bytes, wrappedKey] = await Promise.all([
    crypto.subtle.encrypt({ name: AES.name, iv }, key, new TextEncoder().encode(text)),
    crypto.subtle.wrapKey("raw", key, masterKey, { name: AES.name, iv: randomIv() }),
  ]);
  return { key, iv, bytes: new Uint8Array(bytes), wrappedKey: new Uint8Array(wrappedKey) };
}

export function CipherDemo() {
  const [text, setText] = useState("Passport X4471902, expires 2031");
  const [sealed, setSealed] = useState<Sealed | null>(null);
  const [altered, setAltered] = useState<Set<number>>(new Set());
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
    <div className="rounded-md bg-cipher p-5 text-cipher-ink sm:p-7">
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
      <p className="mt-3 text-sm text-cipher-muted">
        The dimmer {TAG_BYTES} bytes are the tag that makes changes detectable. The key is stored encrypted too:{" "}
        <span className="font-mono">{Array.from(sealed?.wrappedKey.slice(0, 6) ?? [], hex).join("")}…</span>
      </p>

      <div className="mt-6 border-t border-cipher-line pt-5" aria-live="polite">
        <p className="text-sm text-cipher-muted">What you get back</p>
        <p className={`mt-1 min-h-[3.1rem] break-words text-lg leading-snug ${opened === null ? "text-cipher-altered" : ""}`}>
          {opened ?? `Refused. ${altered.size === 1 ? "One byte" : `${altered.size} bytes`} changed, so it won't open.`}
        </p>
      </div>
    </div>
  );
}
