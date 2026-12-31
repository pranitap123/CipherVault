import { httpClient } from "./httpClient";
import type { CipherVaultApi } from "./client";

export const api: CipherVaultApi = httpClient;
export { onSessionLost } from "./session";
