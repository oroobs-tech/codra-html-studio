CREATE TABLE IF NOT EXISTS visits (id TEXT PRIMARY KEY, name TEXT NOT NULL, class_name TEXT NOT NULL, started_at TEXT NOT NULL, updated_at TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS progress (id TEXT PRIMARY KEY, visit_id TEXT NOT NULL REFERENCES visits(id), lesson INTEGER NOT NULL, revision INTEGER NOT NULL, attempts INTEGER NOT NULL, hints INTEGER NOT NULL, outcome TEXT NOT NULL, seconds INTEGER NOT NULL, certificate_at TEXT, error_counts TEXT NOT NULL, updated_at TEXT NOT NULL, deleted_at TEXT, UNIQUE(visit_id,lesson));
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS progress_lesson_idx ON progress(lesson, updated_at);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS teacher_config (id INTEGER PRIMARY KEY CHECK(id=1), password_digest TEXT NOT NULL, salt TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS teacher_sessions (digest TEXT PRIMARY KEY, expires_at INTEGER NOT NULL);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS login_limits (id INTEGER PRIMARY KEY CHECK(id=1), window_start INTEGER NOT NULL, attempts INTEGER NOT NULL);
