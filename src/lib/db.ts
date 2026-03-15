import Database from "better-sqlite3";
import path from "node:path";

const DB_PATH = path.join(process.cwd(), "data", "studio.db");

let _db: Database.Database | null = null;

export function getDb(): Database.Database {
  if (!_db) {
    const fs = require("node:fs");
    const dir = path.dirname(DB_PATH);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    _db = new Database(DB_PATH);
    _db.pragma("journal_mode = WAL");
    _db.pragma("foreign_keys = ON");
    migrate(_db);
  }
  return _db;
}

function migrate(db: Database.Database) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS models (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      avatar_url TEXT DEFAULT '',
      style TEXT DEFAULT '',
      platforms TEXT DEFAULT '[]',
      strategy TEXT DEFAULT '',
      notes TEXT DEFAULT '',
      created_at INTEGER NOT NULL DEFAULT (unixepoch()),
      updated_at INTEGER NOT NULL DEFAULT (unixepoch())
    );

    CREATE TABLE IF NOT EXISTS generations (
      id TEXT PRIMARY KEY,
      model_id TEXT,
      engine TEXT NOT NULL DEFAULT 'kling',
      task_type TEXT NOT NULL DEFAULT 'text2video',
      prompt TEXT NOT NULL DEFAULT '',
      negative_prompt TEXT DEFAULT '',
      params TEXT DEFAULT '{}',
      status TEXT NOT NULL DEFAULT 'pending',
      status_msg TEXT DEFAULT '',
      video_url TEXT DEFAULT '',
      external_task_id TEXT DEFAULT '',
      cost REAL DEFAULT 0,
      created_at INTEGER NOT NULL DEFAULT (unixepoch()),
      updated_at INTEGER NOT NULL DEFAULT (unixepoch()),
      FOREIGN KEY (model_id) REFERENCES models(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS analytics_snapshots (
      id TEXT PRIMARY KEY,
      model_id TEXT,
      platform TEXT NOT NULL,
      followers INTEGER DEFAULT 0,
      views INTEGER DEFAULT 0,
      likes INTEGER DEFAULT 0,
      comments INTEGER DEFAULT 0,
      shares INTEGER DEFAULT 0,
      engagement_rate REAL DEFAULT 0,
      extra TEXT DEFAULT '{}',
      snapshot_date TEXT NOT NULL,
      created_at INTEGER NOT NULL DEFAULT (unixepoch()),
      FOREIGN KEY (model_id) REFERENCES models(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS content_posts (
      id TEXT PRIMARY KEY,
      model_id TEXT,
      platform TEXT NOT NULL,
      generation_id TEXT,
      url TEXT DEFAULT '',
      caption TEXT DEFAULT '',
      hashtags TEXT DEFAULT '',
      posted_at TEXT,
      published_at TEXT,
      views INTEGER DEFAULT 0,
      likes INTEGER DEFAULT 0,
      comments INTEGER DEFAULT 0,
      shares INTEGER DEFAULT 0,
      notes TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'published',
      created_at INTEGER NOT NULL DEFAULT (unixepoch()),
      FOREIGN KEY (model_id) REFERENCES models(id) ON DELETE CASCADE,
      FOREIGN KEY (generation_id) REFERENCES generations(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS chat_messages (
      id TEXT PRIMARY KEY,
      role TEXT NOT NULL CHECK(role IN ('user','agent','system')),
      content TEXT NOT NULL,
      agent_type TEXT DEFAULT 'analyst',
      model_context TEXT DEFAULT '',
      created_at INTEGER NOT NULL DEFAULT (unixepoch())
    );

    CREATE TABLE IF NOT EXISTS strategy_goals (
      id TEXT PRIMARY KEY,
      model_id TEXT NOT NULL,
      title TEXT NOT NULL,
      description TEXT DEFAULT '',
      target_value REAL DEFAULT 0,
      current_value REAL DEFAULT 0,
      metric TEXT DEFAULT '',
      deadline TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'active',
      created_at INTEGER NOT NULL DEFAULT (unixepoch()),
      updated_at INTEGER NOT NULL DEFAULT (unixepoch()),
      FOREIGN KEY (model_id) REFERENCES models(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS trends (
      id TEXT PRIMARY KEY,
      platform TEXT NOT NULL,
      type TEXT NOT NULL DEFAULT 'hashtag',
      title TEXT NOT NULL,
      description TEXT DEFAULT '',
      score INTEGER DEFAULT 5,
      relevance TEXT DEFAULT 'medium',
      source_url TEXT DEFAULT '',
      video_count INTEGER DEFAULT 0,
      view_count INTEGER DEFAULT 0,
      creator_count INTEGER DEFAULT 0,
      country TEXT DEFAULT 'US',
      period INTEGER DEFAULT 7,
      rank INTEGER DEFAULT 0,
      trend_direction TEXT DEFAULT 'stable',
      raw_data TEXT DEFAULT '{}',
      created_at INTEGER NOT NULL DEFAULT (unixepoch())
    );

    CREATE TABLE IF NOT EXISTS analytics_screenshots (
      id TEXT PRIMARY KEY,
      model_id TEXT,
      platform TEXT NOT NULL DEFAULT 'tiktok',
      filename TEXT NOT NULL,
      original_name TEXT NOT NULL,
      parsed_data TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'uploaded',
      created_at INTEGER NOT NULL DEFAULT (unixepoch()),
      FOREIGN KEY (model_id) REFERENCES models(id) ON DELETE SET NULL
    );
  `);

  // Migrate trends table: add new columns if missing
  const addCol = (table: string, col: string, def: string) => {
    try { db.exec(`ALTER TABLE ${table} ADD COLUMN ${col} ${def}`); } catch {}
  };
  addCol("content_posts", "url", "TEXT DEFAULT ''");
  addCol("content_posts", "published_at", "TEXT");
  addCol("content_posts", "status", "TEXT NOT NULL DEFAULT 'published'");
  addCol("analytics_screenshots", "post_id", "TEXT");
  addCol("trends", "video_count", "INTEGER DEFAULT 0");
  addCol("trends", "view_count", "INTEGER DEFAULT 0");
  addCol("trends", "creator_count", "INTEGER DEFAULT 0");
  addCol("trends", "country", "TEXT DEFAULT 'US'");
  addCol("trends", "period", "INTEGER DEFAULT 7");
  addCol("trends", "trend_direction", "TEXT DEFAULT 'stable'");
  addCol("trends", "raw_data", "TEXT DEFAULT '{}'");

  // Models: agent-related fields
  addCol("models", "appearance", "TEXT DEFAULT ''");
  addCol("models", "best_formats", "TEXT DEFAULT ''");
  addCol("models", "avoid", "TEXT DEFAULT ''");

  // Models: Phase 3.5 — extended profile
  addCol("models", "location", "TEXT DEFAULT ''");
  addCol("models", "timezone", "TEXT DEFAULT ''");
  addCol("models", "photos", "TEXT DEFAULT '[]'");
  addCol("models", "distinguishing_features", "TEXT DEFAULT ''");
  addCol("models", "ethnicity_look", "TEXT DEFAULT ''");
  addCol("models", "clothing_style", "TEXT DEFAULT ''");
  addCol("models", "photo_quality_notes", "TEXT DEFAULT ''");

  // Models: Phase 3.6 — Angles
  addCol("models", "primary_angle", "TEXT DEFAULT ''");
  addCol("models", "secondary_angles", "TEXT DEFAULT '[]'");
  addCol("models", "angle_backstory", "TEXT DEFAULT ''");
  addCol("models", "angle_props", "TEXT DEFAULT '[]'");

  // Models: photo descriptions — per-photo text descriptions for agent context
  addCol("models", "photo_descriptions", "TEXT DEFAULT '{}'");
}
