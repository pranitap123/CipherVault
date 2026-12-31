import bcrypt from "bcrypt";

const ROUNDS = 12;

export const hashPassword = (password: string) => bcrypt.hash(password, ROUNDS);
export const needsRehash = (hash: string) => bcrypt.getRounds(hash) < ROUNDS;

const dummyHash = hashPassword("timing-equaliser");

/** With no hash, does the same work anyway so timing doesn't reveal which emails exist. */
export async function verifyPassword(password: string, hash: string | undefined) {
    const matches = await bcrypt.compare(password, hash ?? (await dummyHash));
    return hash !== undefined && matches;
}
