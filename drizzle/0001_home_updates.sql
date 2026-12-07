CREATE TABLE home_catalog_imports (fingerprint TEXT PRIMARY KEY NOT NULL);
--> statement-breakpoint
CREATE TABLE home_arrivals (entry TEXT PRIMARY KEY NOT NULL, available_at INTEGER);
--> statement-breakpoint
CREATE TABLE home_views (account TEXT PRIMARY KEY NOT NULL, viewed_at INTEGER NOT NULL, previous_viewed_at INTEGER);
