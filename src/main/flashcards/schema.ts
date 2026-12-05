// Phase 9c — SQLite schema for the real Flashcards service (migration v4).

export const FLASHCARDS_MIGRATION_VERSION = 4;

export const FLASHCARDS_MIGRATION = {
  version: FLASHCARDS_MIGRATION_VERSION,
  name: 'create-flashcards-tables',
  sql: `
    CREATE TABLE IF NOT EXISTS flashcards_nodes (
      id TEXT PRIMARY KEY,
      parent_id TEXT,
      kind TEXT NOT NULL,
      name TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      legacy_json TEXT
    );
    CREATE TABLE IF NOT EXISTS flashcards_cards (
      id TEXT PRIMARY KEY,
      topic_id TEXT NOT NULL,
      front TEXT NOT NULL,
      back TEXT NOT NULL,
      front_image_data_url TEXT,
      back_image_data_url TEXT,
      tags_json TEXT NOT NULL,
      ease_factor REAL NOT NULL,
      interval_days REAL NOT NULL,
      repetitions INTEGER NOT NULL,
      lapses INTEGER NOT NULL,
      learning_step INTEGER NOT NULL,
      due_at INTEGER NOT NULL,
      suspended INTEGER NOT NULL,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      legacy_json TEXT
    );
    CREATE TABLE IF NOT EXISTS flashcards_reviews (
      id TEXT PRIMARY KEY,
      card_id TEXT NOT NULL,
      topic_id TEXT NOT NULL,
      rating INTEGER NOT NULL,
      timestamp INTEGER NOT NULL,
      elapsed_ms INTEGER NOT NULL,
      prev_interval_days REAL NOT NULL,
      next_interval_days REAL NOT NULL,
      prev_ease_factor REAL NOT NULL,
      next_ease_factor REAL NOT NULL,
      prev_reps INTEGER NOT NULL,
      next_reps INTEGER NOT NULL,
      prev_lapses INTEGER NOT NULL,
      legacy_json TEXT
    );
    CREATE TABLE IF NOT EXISTS flashcards_settings (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      leech_threshold INTEGER NOT NULL,
      fuzz_enabled INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS flashcards_legacy_sessions (
      id TEXT PRIMARY KEY,
      raw_json TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_flashcards_cards_topic ON flashcards_cards(topic_id);
    CREATE INDEX IF NOT EXISTS idx_flashcards_cards_due ON flashcards_cards(due_at);
    CREATE INDEX IF NOT EXISTS idx_flashcards_reviews_card ON flashcards_reviews(card_id);
    CREATE INDEX IF NOT EXISTS idx_flashcards_reviews_time ON flashcards_reviews(timestamp);
  `,
};
