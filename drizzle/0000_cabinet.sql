CREATE TABLE sessions (token TEXT PRIMARY KEY NOT NULL, username TEXT NOT NULL, expires_at INTEGER NOT NULL);
--> statement-breakpoint
CREATE INDEX sessions_expiry ON sessions (expires_at);
--> statement-breakpoint
CREATE TABLE login_attempts (client TEXT PRIMARY KEY NOT NULL, tries INTEGER NOT NULL, expires_at INTEGER NOT NULL);
--> statement-breakpoint
CREATE INDEX login_attempts_expiry ON login_attempts (expires_at);
--> statement-breakpoint
CREATE TABLE room_drafts (account TEXT NOT NULL, id TEXT NOT NULL, created_at TEXT NOT NULL, record TEXT NOT NULL, PRIMARY KEY (account, id));
--> statement-breakpoint
CREATE INDEX room_drafts_by_account ON room_drafts (account, created_at DESC);
