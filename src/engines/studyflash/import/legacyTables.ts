// Phase 9a — source-table access and legacy-value helpers for the reader.
//
// Everything in this file operates on an already-copied database. No helper
// writes to the file; the reader opens that copy read-only.

import { DatabaseSync } from 'node:sqlite';
import type { LegacyTable } from './types';
import { asString, hashKey, sourceId, uniqueStrings } from './values';

export const REQUIRED_TABLES = [
  'years',
  'semesters',
  'courses',
  'topics',
  'flashcards',
  'review_logs',
  'study_sessions',
] as const;

export const KNOWN_COLUMNS: Record<string, string[]> = {
  years: ['id', 'label'],
  semesters: ['id', 'year_id', 'label'],
  courses: ['id', 'semester_id', 'name', 'code'],
  topics: ['id', 'course_id', 'name', 'notes_link'],
  flashcards: [
    'id',
    'topic_id',
    'question',
    'answer',
    'ease_factor',
    'interval',
    'repetitions',
    'due_date',
    'created_at',
    'tags_json',
    'tags',
    'front_image_data_url',
    'back_image_data_url',
    'front_image',
    'back_image',
  ],
  review_logs: ['id', 'flashcard_id', 'reviewed_at', 'quality_rating'],
  study_sessions: ['id', 'course_id', 'started_at', 'duration_min', 'kind'],
  tags: ['id', 'flashcard_id', 'tag', 'name'],
  card_tags: ['flashcard_id', 'tag_id'],
  media: ['id', 'flashcard_id', 'side', 'data_url', 'url', 'data'],
};

/** Known source columns Soren has no dedicated field for; preserved in legacyJson. */
const UNMAPPED_KNOWN_COLUMNS: Record<string, string[]> = {
  courses: ['code'],
  topics: ['notes_link'],
};

const IMAGE_DATA_URL_RE = /^data:image\/(png|jpeg|jpg|webp|gif|svg\+xml);base64,[a-zA-Z0-9+/=]+$/i;

export function readTable(db: DatabaseSync, name: string): LegacyTable | null {
  const exists = db
    .prepare("SELECT 1 AS present FROM sqlite_master WHERE type='table' AND name = ?")
    .get(name) as { present?: number } | undefined;
  if (!exists) return null;
  const columns = db
    .prepare(`PRAGMA table_info("${name}")`)
    .all()
    .map((column) => String((column as { name: unknown }).name));
  const rows = db.prepare(`SELECT * FROM "${name}"`).all() as Array<Record<string, unknown>>;
  return { name, columns, rows };
}

export interface TagIndex {
  byCard: Map<string, string[]>;
  count: number;
}

export function readTags(tables: Map<string, LegacyTable>): TagIndex {
  const byCard = new Map<string, string[]>();
  let count = 0;
  const tags = tables.get('tags');
  if (tags && tags.columns.includes('flashcard_id')) {
    const tagColumn = tags.columns.includes('tag') ? 'tag' : tags.columns.includes('name') ? 'name' : null;
    if (tagColumn) {
      for (const row of tags.rows) {
        count += 1;
        const cardId = sourceId(row.flashcard_id);
        const tag = asString(row[tagColumn]).trim().replace(/^#/, '');
        if (!cardId || !tag) continue;
        byCard.set(cardId, [...(byCard.get(cardId) ?? []), tag]);
      }
    }
  }
  const links = tables.get('card_tags');
  if (links && tags && tags.columns.includes('id') && tags.columns.includes('name')) {
    const names = new Map(
      tags.rows.map((row) => [sourceId(row.id), asString(row.name).trim().replace(/^#/, '')]),
    );
    for (const row of links.rows) {
      count += 1;
      const cardId = sourceId(row.flashcard_id);
      const tag = names.get(sourceId(row.tag_id)) ?? '';
      if (!cardId || !tag) continue;
      byCard.set(cardId, [...(byCard.get(cardId) ?? []), tag]);
    }
  }
  for (const [cardId, values] of byCard) byCard.set(cardId, uniqueStrings(values));
  return { byCard, count };
}

export interface MediaIndex {
  front: Map<string, string>;
  back: Map<string, string>;
  count: number;
}

function mediaSide(value: unknown): 'front' | 'back' | null {
  const side = asString(value).trim().toLowerCase();
  if (side === 'front' || side === 'question') return 'front';
  if (side === 'back' || side === 'answer') return 'back';
  return null;
}

export function readMedia(tables: Map<string, LegacyTable>): MediaIndex {
  const front = new Map<string, string>();
  const back = new Map<string, string>();
  let count = 0;
  const media = tables.get('media');
  if (!media) return { front, back, count };
  const dataColumn = media.columns.includes('data_url')
    ? 'data_url'
    : media.columns.includes('url')
      ? 'url'
      : media.columns.includes('data')
        ? 'data'
        : null;
  if (!dataColumn) return { front, back, count };
  for (const row of media.rows) {
    count += 1;
    const cardId = sourceId(row.flashcard_id);
    const side = mediaSide(row.side);
    const url = asString(row[dataColumn]).trim();
    if (!cardId || !side || !IMAGE_DATA_URL_RE.test(url)) continue;
    (side === 'front' ? front : back).set(cardId, url);
  }
  return { front, back, count };
}

export function rowExtras(
  row: Record<string, unknown>,
  table: string,
  unknownColumns: string[],
): Record<string, unknown> {
  const keep = new Set([...(UNMAPPED_KNOWN_COLUMNS[table] ?? []), ...unknownColumns]);
  const extras: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(row)) {
    if (!keep.has(key)) continue;
    if (value === undefined || value === null) continue;
    if (typeof value === 'string' && value === '') continue;
    extras[key] = value;
  }
  return extras;
}

/** Preserve unmapped source columns verbatim; never invent a replacement value. */
export function legacyJson(
  row: Record<string, unknown>,
  table: string,
  unknownColumns: string[],
): string | undefined {
  const extras = rowExtras(row, table, unknownColumns);
  if (Object.keys(extras).length === 0) return undefined;
  try {
    return JSON.stringify(extras);
  } catch {
    return JSON.stringify({ sourceTable: table, note: 'unserializable extra columns' });
  }
}

export function cardTags(row: Record<string, unknown>, index: TagIndex): string[] {
  const id = sourceId(row.id);
  const tags = [...(index.byCard.get(id) ?? [])];
  const rawJson = asString(row.tags_json).trim();
  if (rawJson) {
    try {
      const parsed: unknown = JSON.parse(rawJson);
      if (Array.isArray(parsed)) {
        tags.push(...parsed.map((value) => asString(value).replace(/^#/, '')));
      }
    } catch {
      tags.push(...rawJson.split(/[,;]+/));
    }
  }
  const rawTags = asString(row.tags).trim();
  if (rawTags) tags.push(...rawTags.split(/[,;]+/));
  return uniqueStrings(tags);
}

export function cardMedia(
  row: Record<string, unknown>,
  index: MediaIndex,
): { front?: string; back?: string } {
  const id = sourceId(row.id);
  const front =
    asString(row.front_image_data_url ?? row.front_image).trim() || index.front.get(id) || undefined;
  const back =
    asString(row.back_image_data_url ?? row.back_image).trim() || index.back.get(id) || undefined;
  return {
    front: front && IMAGE_DATA_URL_RE.test(front) ? front : undefined,
    back: back && IMAGE_DATA_URL_RE.test(back) ? back : undefined,
  };
}

export function duplicateKey(table: string, row: Record<string, unknown>): string | null {
  if (table === 'flashcards') {
    const topic = sourceId(row.topic_id);
    const question = asString(row.question).trim().toLowerCase();
    const answer = asString(row.answer).trim().toLowerCase();
    return topic && question && answer ? hashKey([table, topic, question, answer]) : null;
  }
  if (table === 'review_logs') {
    const card = sourceId(row.flashcard_id);
    const at = asString(row.reviewed_at).trim();
    const rating = asString(row.quality_rating).trim();
    return card && at ? hashKey([table, card, at, rating]) : null;
  }
  return null;
}
