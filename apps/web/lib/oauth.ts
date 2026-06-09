/**
 * OAuth framework for cloud/email connectors. Generic enough to add providers by
 * dropping a config in CONFIGS; Google Drive is the first wired provider.
 *
 * Tokens are packed as JSON into the existing `connection.accessToken` text column
 * (no migration): { access, refresh, expiresAt }. Local-first, single-user — the
 * token never leaves this machine except to the provider over TLS.
 *
 * A provider is only usable when its client id/secret are present in the
 * environment (the user must register an OAuth app and add them to .env.local);
 * `oauthConfigured` gates the UI so we never show a dead "Connect".
 */
export type OAuthProviderId = "google_drive";

type OAuthConfig = {
  authUrl: string;
  tokenUrl: string;
  userInfoUrl: string;
  scopes: string[];
  clientIdEnv: string;
  clientSecretEnv: string;
};

const CONFIGS: Record<OAuthProviderId, OAuthConfig> = {
  google_drive: {
    authUrl: "https://accounts.google.com/o/oauth2/v2/auth",
    tokenUrl: "https://oauth2.googleapis.com/token",
    userInfoUrl: "https://www.googleapis.com/oauth2/v3/userinfo",
    // Read-only file metadata + the account email (to label the connection).
    scopes: ["https://www.googleapis.com/auth/drive.metadata.readonly", "openid", "email"],
    clientIdEnv: "GOOGLE_CLIENT_ID",
    clientSecretEnv: "GOOGLE_CLIENT_SECRET",
  },
};

export function isOAuthProvider(v: string): v is OAuthProviderId {
  return Object.prototype.hasOwnProperty.call(CONFIGS, v);
}

function creds(p: OAuthProviderId): { id: string; secret: string } | null {
  const cfg = CONFIGS[p];
  const id = process.env[cfg.clientIdEnv];
  const secret = process.env[cfg.clientSecretEnv];
  return id && secret ? { id, secret } : null;
}

/** True when the provider's OAuth app credentials are configured in the env. */
export function oauthConfigured(p: string): boolean {
  return isOAuthProvider(p) && creds(p) !== null;
}

export function buildAuthUrl(p: OAuthProviderId, redirectUri: string, state: string): string | null {
  const c = creds(p);
  if (!c) return null;
  const cfg = CONFIGS[p];
  const qs = new URLSearchParams({
    client_id: c.id,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: cfg.scopes.join(" "),
    access_type: "offline", // ask for a refresh token
    prompt: "consent",
    state,
  });
  return `${cfg.authUrl}?${qs.toString()}`;
}

export type TokenSet = { access: string; refresh: string | null; expiresAt: number };

export async function exchangeCode(p: OAuthProviderId, code: string, redirectUri: string): Promise<TokenSet> {
  const c = creds(p);
  if (!c) throw new Error("oauth not configured");
  const cfg = CONFIGS[p];
  const resp = await fetch(cfg.tokenUrl, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ code, client_id: c.id, client_secret: c.secret, redirect_uri: redirectUri, grant_type: "authorization_code" }),
  });
  if (!resp.ok) throw new Error(`token exchange failed: ${resp.status}`);
  const d = (await resp.json()) as { access_token: string; refresh_token?: string; expires_in?: number };
  return { access: d.access_token, refresh: d.refresh_token ?? null, expiresAt: Date.now() + (d.expires_in ?? 3600) * 1000 };
}

export async function refreshAccessToken(p: OAuthProviderId, refresh: string): Promise<TokenSet> {
  const c = creds(p);
  if (!c) throw new Error("oauth not configured");
  const cfg = CONFIGS[p];
  const resp = await fetch(cfg.tokenUrl, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ refresh_token: refresh, client_id: c.id, client_secret: c.secret, grant_type: "refresh_token" }),
  });
  if (!resp.ok) throw new Error(`token refresh failed: ${resp.status}`);
  const d = (await resp.json()) as { access_token: string; expires_in?: number };
  return { access: d.access_token, refresh, expiresAt: Date.now() + (d.expires_in ?? 3600) * 1000 };
}

export async function fetchAccountEmail(p: OAuthProviderId, accessToken: string): Promise<string | null> {
  const cfg = CONFIGS[p];
  try {
    const resp = await fetch(cfg.userInfoUrl, { headers: { authorization: `Bearer ${accessToken}` } });
    if (!resp.ok) return null;
    const d = (await resp.json()) as { email?: string };
    return d.email ?? null;
  } catch {
    return null;
  }
}

// --- token packing into the connection.accessToken text column ---
export function packTokens(t: TokenSet): string {
  return JSON.stringify(t);
}
export function unpackTokens(raw: string | null): TokenSet | null {
  if (!raw) return null;
  try {
    const t = JSON.parse(raw) as Partial<TokenSet>;
    if (typeof t.access === "string") return { access: t.access, refresh: t.refresh ?? null, expiresAt: t.expiresAt ?? 0 };
  } catch {
    /* not JSON (e.g. a GitHub PAT) */
  }
  return null;
}

/** Return a valid access token, refreshing if expired. May update the stored set. */
export async function validAccessToken(p: OAuthProviderId, tokens: TokenSet): Promise<{ token: string; refreshed: TokenSet | null }> {
  if (tokens.expiresAt > Date.now() + 60_000) return { token: tokens.access, refreshed: null };
  if (!tokens.refresh) return { token: tokens.access, refreshed: null }; // no refresh available; try as-is
  const next = await refreshAccessToken(p, tokens.refresh);
  return { token: next.access, refreshed: next };
}
