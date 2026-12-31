import type { VaultFile } from "../../types";
import { Seal } from "../../components/seal/Seal";
import { formatBytes, formatDate } from "../../lib/format";

/** The face of a file in a grid: its seal, name and size. Wrap it in a link or button with the class "group". */
export function FileCover({ file }: { file: VaultFile }) {
  return (
    <>
      <span className="block overflow-hidden rounded-md">
        <Seal tag={file.seal} animate className="w-full" />
      </span>
      <span className="mt-3 block truncate font-medium group-hover:text-accent">{file.originalFilename}</span>
      <span className="mt-0.5 block truncate text-sm text-ink-faint">
        {formatBytes(file.sizeBytes)}, {formatDate(file.createdAt)}
      </span>
    </>
  );
}
