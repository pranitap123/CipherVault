// Finishes a master key rotation. Full procedure: docs/RUNBOOK.md.
//
// Run it with the environment the API is already using, where MASTER_KEY is the
// new key and MASTER_KEY_PREVIOUS the old one. The API reads data under either
// key, so there is no downtime.
import { env } from "../config/env.js";
import prisma from "../config/prisma.js";
import { rotateMasterKey } from "../services/keyRotation.js";

async function main() {
    if (!env.MASTER_KEY_PREVIOUS) {
        throw new Error("Set MASTER_KEY to the new key and MASTER_KEY_PREVIOUS to the old one.");
    }
    if (env.MASTER_KEY_PREVIOUS.toLowerCase() === env.MASTER_KEY.toLowerCase()) {
        throw new Error("MASTER_KEY and MASTER_KEY_PREVIOUS are identical — nothing to rotate.");
    }
    const { rotated, alreadyCurrent, failed } = await rotateMasterKey(
        Buffer.from(env.MASTER_KEY_PREVIOUS, "hex"),
        Buffer.from(env.MASTER_KEY, "hex")
    );
    console.log(`Rotated: ${rotated}  Already current: ${alreadyCurrent}  Failed: ${failed}`);
    if (failed) {
        console.error("Keep MASTER_KEY_PREVIOUS set: some data still needs it. Fix the errors above and re-run.");
        process.exitCode = 1;
    } else {
        console.log("Done. You can now remove MASTER_KEY_PREVIOUS and restart the app.");
    }
}

main()
    .catch((error) => {
        console.error("Rotation failed:", error);
        process.exitCode = 1;
    })
    .finally(() => prisma.$disconnect());
