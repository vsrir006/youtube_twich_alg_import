// Google Identity Services (token model), loaded in the browser.
// The access token lives only in memory; nothing is stored.

export const YOUTUBE_SCOPE = "https://www.googleapis.com/auth/youtube.readonly";
const GSI_SRC = "https://accounts.google.com/gsi/client";

interface TokenResponse {
  access_token?: string;
  error?: string;
  error_description?: string;
}
interface TokenClient {
  requestAccessToken(overrides?: { prompt?: string }): void;
}
interface GoogleOAuth2 {
  initTokenClient(config: {
    client_id: string;
    scope: string;
    callback: (r: TokenResponse) => void;
    error_callback?: (e: { type: string }) => void;
  }): TokenClient;
  revoke(token: string, done?: () => void): void;
  hasGrantedAllScopes(r: TokenResponse, ...scopes: string[]): boolean;
}
declare global {
  interface Window {
    google?: { accounts: { oauth2: GoogleOAuth2 } };
  }
}

export class SignInError extends Error {
  constructor(
    public kind: "popup_blocked" | "cancelled" | "denied" | "config" | "load",
    message: string,
  ) {
    super(message);
    this.name = "SignInError";
  }
}

let loading: Promise<GoogleOAuth2> | null = null;

/** Load the GIS script once. */
export function loadGoogle(): Promise<GoogleOAuth2> {
  if (window.google?.accounts?.oauth2) return Promise.resolve(window.google.accounts.oauth2);
  loading ??= new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = GSI_SRC;
    s.async = true;
    s.onload = () =>
      window.google?.accounts?.oauth2
        ? resolve(window.google.accounts.oauth2)
        : reject(new SignInError("load", "Google sign-in failed to load."));
    s.onerror = () => {
      loading = null;
      reject(new SignInError("load", "Google sign-in failed to load. Is an ad blocker on?"));
    };
    document.head.appendChild(s);
  });
  return loading;
}

/**
 * Ask the user for a read-only YouTube token. Must be called from a click
 * handler (after loadGoogle() has resolved) or browsers block the popup.
 */
export function requestYoutubeToken(oauth2: GoogleOAuth2, clientId: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const client = oauth2.initTokenClient({
      client_id: clientId,
      scope: YOUTUBE_SCOPE,
      callback: (r) => {
        if (r.error || !r.access_token) {
          reject(new SignInError("denied", "Google sign-in was not completed."));
        } else if (!oauth2.hasGrantedAllScopes(r, YOUTUBE_SCOPE)) {
          reject(new SignInError("denied", "YouTube access wasn't allowed. Tick the YouTube box when you connect."));
        } else {
          resolve(r.access_token);
        }
      },
      error_callback: (e) => {
        if (e.type === "popup_failed_to_open") {
          reject(new SignInError("popup_blocked", "Your browser blocked the Google popup. Allow popups and try again."));
        } else {
          reject(new SignInError("cancelled", "Sign-in window was closed."));
        }
      },
    });
    client.requestAccessToken();
  });
}

export function revokeToken(token: string): Promise<void> {
  return new Promise((resolve) => {
    const oauth2 = window.google?.accounts?.oauth2;
    if (!oauth2) return resolve();
    oauth2.revoke(token, () => resolve());
  });
}
