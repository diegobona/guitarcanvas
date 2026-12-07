CREATE TABLE auth_users (
  id TEXT PRIMARY KEY, google_sub TEXT NOT NULL UNIQUE, email TEXT NOT NULL,
  guest_id TEXT NOT NULL UNIQUE REFERENCES paid_guests(id), created_at INTEGER NOT NULL
);
ALTER TABLE paid_guests ADD COLUMN user_id TEXT REFERENCES auth_users(id);
CREATE TABLE auth_sessions (
  token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES auth_users(id),
  mode TEXT NOT NULL, expires_at INTEGER NOT NULL
);
CREATE INDEX auth_sessions_expiry ON auth_sessions(expires_at);
CREATE TABLE auth_states (
  state_hash TEXT PRIMARY KEY, verifier TEXT NOT NULL, nonce TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);
