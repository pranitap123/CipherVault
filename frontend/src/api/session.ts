import axios from "axios";
import type { User } from "../types";

export const API_URL: string = import.meta.env.VITE_API_URL ?? "http://localhost:3000";

export interface SessionResponse {
  user: User;
  tokens: { accessToken: string };
}

// Held in memory only. Anything in localStorage can be read by injected
// scripts; the refresh token is in an httpOnly cookie that no script can see.
let accessToken: string | null = null;
export const getAccessToken = () => accessToken;
export const setAccessToken = (token: string | null) => {
  accessToken = token;
};

let notifySessionLost = () => {};
/** Registers what to do when the server ends a session we thought was live. */
export const onSessionLost = (handler: () => void) => {
  notifySessionLost = handler;
};

/** For calls to /auth, the only path the refresh cookie is sent to. */
export const authHttp = axios.create({ baseURL: `${API_URL}/auth`, withCredentials: true });

let refreshing: Promise<SessionResponse> | null = null;

/**
 * Refresh tokens work once, so concurrent callers share a single request, and a
 * lock makes other tabs take turns: they share the same cookie.
 */
export function refreshSession(): Promise<SessionResponse> {
  const tokenBefore = accessToken;
  const request = async () => (await authHttp.post<SessionResponse>("/refresh")).data;
  refreshing ??= (navigator.locks ? navigator.locks.request("cv-refresh", request) : request())
    .then((session) => {
      setAccessToken(session.tokens.accessToken);
      return session;
    })
    .catch((error: unknown) => {
      // Only a refusal ends the session. A network blip shouldn't sign anyone out.
      if (axios.isAxiosError(error) && error.response?.status === 401) {
        // Someone may have signed in again while this was in flight.
        if (accessToken === tokenBefore) {
          setAccessToken(null);
          if (tokenBefore) notifySessionLost();
        }
      }
      throw error;
    })
    .finally(() => {
      refreshing = null;
    });
  return refreshing;
}
