// Phase 9a — read-only StudyFlash database reader.
//
// Opens a *copy* (the caller must copy the original plus -wal/-shm first), maps
// the StudyFlash schema into Soren's snapshot types, and reports anomalies
// instead of silently repairing them. Unknown columns are retained in
// `legacyJson` on the mapped node/card/review row.

import { DatabaseSync } from 'node:sqlite';
import type {
  FlashcardItem,
  FlashcardNode,
  ReviewLogEntry,
} from '@/services/flashcards/flashcards.types';
import type {
  FlashcardsImportAnomaly,
  FlashcardsImportDuplicate,
} from '@/contract/flashcardsImport';
import {
  EMPTY_COUNTS,
  DEFAULT_SETTINGS,
  type LegacySessionRow,
  type LegacyTable,
  type StudyFlashReadResult,
} from './types';
import {
  asFiniteNumber,
  asInt,
  asString,
  cleanText,
  formatLegacyDate,
  hashKey,
  mappedId,
  parseLegacyDate,
  sourceId,
  uniqueStrings,
} from './values';

const MAX_ANOMALIES = 500;
const MAX_DUPLICATES = 200;
const REQUIRED_TABLES = [
  'years',
  'semesters',
  'courses',
  'topics',
  'flashcards',
  'review_logs',
  'study_sessions',
] as const;

const KNOWN_COLUMNS: Record<string, string[]> = {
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

const UNMAPPED_KNOWN_COLUMNS: Record<string, string[]> = {
  courses: ['code'],
  topics: ['notes_link'],
};

const IMAGE_DATA_URL_RE = /^data:image\/(png|jpeg|jpg|webp|gif|svg\+xml);base64,[a-zA-Z0-9+/=]+$/i;

function readTable(db: DatabaseSync, name: string): LegacyTable | null {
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

interface TagIndex {
  byCard: Map<string, string[]>;
  count: number;
}

function readTags(tables: Map<string, LegacyTable>): TagIndex {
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

interface MediaIndex {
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

function readMedia(tables: Map<string, LegacyTable>): MediaIndex {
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

function rowExtras(row: Record<string, unknown>, table: string, columns: string[]): Record<string, unknown> {
  const keep = new Set([...(UNMAPPED_KNOWN_COLUMNS[table] ?? []), ...columns]);
  const extras: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(row)) {
    if (!keep.has(key)) continue;
    if (value === undefined || value === null) continue;
    if (typeof value === 'string' && value === '') continue;
    extras[key] = value;
  }
  return extras;
}

function legacyJson(row: Record<string, unknown>, table: string, columns: string[]): string | undefined {
  const extras = rowExtras(row, table, columns);
  if (Object.keys(extras).length === 0) return undefined;
  try {
    return JSON.stringify(extras);
  } catch {
    return JSON.stringify({ sourceTable: table, note: 'unserializable extra columns' });
  }
}

function cardTags(row: Record<string, unknown>, index: TagIndex): string[] {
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

function cardMedia(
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

function duplicateKey(table: string, row: Record<string, unknown>): string | null {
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

export function readStudyFlashSource(file: string): StudyFlashReadResult {
  const db = new DatabaseSync(file, { readOnly: true });
  try {
    const check = db.prepare('PRAGMA quick_check').get() as { quick_check?: string } | undefined;
    if ((check?.quick_check ?? '').toLowerCase() !== 'ok') {
      throw new Error('Source database failed SQLite quick_check.');
    }

    const tables = new Map<string, LegacyTable>();
    for (const name of [
      ...REQUIRED_TABLES,
      'tags',
      'card_tags',
      'media',
    ]) {
      const table = readTable(db, name);
      if (table) tables.set(name, table);
    }

    const anomalies: FlashcardsImportAnomaly[] = [];
    let anomalyOverflow = false;
    const addAnomaly = (
      kind: FlashcardsImportAnomaly['kind'],
      table: string,
      id: string | null,
      detail: string,
    ): void => {
      if (anomalies.length >= MAX_ANOMALIES) {
        if (!anomalyOverflow) {
          anomalyOverflow = true;
          anomalies.push({
            table,
            sourceId: null,
            kind: 'other',
            detail: `Additional anomalies were omitted after ${MAX_ANOMALIES} entries.`,
          });
        }
        return;
      }
      anomalies.push({ table, sourceId: id, kind, detail });
    };

    for (const required of REQUIRED_TABLES) {
      if (!tables.has(required)) {
        addAnomaly('missing-table', required, null, `Required table "${required}" is missing.`);
      }
    }

    const counts = { ...EMPTY_COUNTS };
    const mapped = { ...EMPTY_COUNTS };
    const unknownColumns: Record<string, string[]> = {};
    for (const table of tables.values()) {
      const known = new Set(KNOWN_COLUMNS[table.name] ?? []);
      const unknown = table.columns.filter((column) => !known.has(column));
      if (unknown.length > 0) unknownColumns[table.name] = unknown;
    }

    const tagIndex = readTags(tables);
    const mediaIndex = readMedia(tables);
    counts.tags = tagIndex.count;
    counts.media = mediaIndex.count;

    const nodes: FlashcardNode[] = [];
    const nodeIds = new Set<string>();
    const cards: FlashcardItem[] = [];
    const cardById = new Map<string, FlashcardItem>();
    const reviewLog: ReviewLogEntry[] = [];
    const legacySessions: LegacySessionRow[] = [];
    const nodeDuplicates = new Map<string, number>();
    const cardDuplicates = new Map<string, number>();
    const reviewDuplicates = new Map<string, number>();
    const failCounts = new Map<string, number>();
    const now = Date.now();

    const addNode = (
      table: string,
      kind: FlashcardNode['kind'],
      prefix: string,
      row: Record<string, unknown>,
      parentSource: unknown,
      parentPrefix: string | null,
      nameField: string,
    ): boolean => {
      counts[kind === 'year' ? 'years' : kind === 'semester' ? 'semesters' : kind === 'course' ? 'courses' : 'topics'] += 1;
      const id = sourceId(row.id);
      const cleaned = cleanText(row[nameField]);
      if (!id) {
        addAnomaly('missing-field', table, null, 'Missing numeric id.');
        return false;
      }
      if (!cleaned.text.trim()) {
        addAnomaly('missing-field', table, id, `Missing "${nameField}".`);
        return false;
      }
      if (cleaned.oddEncoding) {
        addAnomaly('odd-encoding', table, id, `"${nameField}" contains replacement/mojibake characters.`);
      }
      const parentId = parentPrefix ? mappedId(parentPrefix, parentSource) : null;
      if (parentPrefix && !nodeIds.has(parentId ?? '')) {
        addAnomaly('orphan', table, id, `Parent ${parentPrefix} ${sourceId(parentSource)} does not exist.`);
        return false;
      }
      const node: FlashcardNode = {
        id: mappedId(prefix, id),
        parentId,
        kind,
        name: cleaned.text.trim(),
        createdAt: parseLegacyDate(row.created_at) ?? now,
        updatedAt: now,
        legacyJson: legacyJson(row, table, unknownColumns[table] ?? []),
      };
      nodes.push(node);
      nodeIds.add(node.id);
      const duplicate = hashKey([kind, parentId ?? '', node.name.toLowerCase()]);
      nodeDuplicates.set(duplicate, (nodeDuplicates.get(duplicate) ?? 0) + 1);
      mapped[kind === 'year' ? 'years' : kind === 'semester' ? 'semesters' : kind === 'course' ? 'courses' : 'topics'] += 1;
      return true;
    };

    const years = tables.get('years');
    for (const row of years?.rows ?? []) addNode('years', 'year', 'year', row, null, null, 'label');
    const semesters = tables.get('semesters');
    for (const row of semesters?.rows ?? []) addNode('semesters', 'semester', 'semester', row, row.year_id, 'year', 'label');
    const courses = tables.get('courses');
    for (const row of courses?.rows ?? []) addNode('courses', 'course', 'course', row, row.semester_id, 'semester', 'name');
    const topics = tables.get('topics');
    for (const row of topics?.rows ?? []) addNode('topics', 'topic', 'topic', row, row.course_id, 'course', 'name');

    const reviews = tables.get('review_logs');
    for (const row of reviews?.rows ?? []) {
      counts.reviews += 1;
      const rating = asInt(row.quality_rating, -1);
      if (rating === 0) {
        const cardId = sourceId(row.flashcard_id);
        failCounts.set(cardId, (failCounts.get(cardId) ?? 0) + 1);
      }
      const duplicate = duplicateKey('review_logs', row);
      if (duplicate) reviewDuplicates.set(duplicate, (reviewDuplicates.get(duplicate) ?? 0) + 1);
    }

    const flashcards = tables.get('flashcards');
    for (const row of flashcards?.rows ?? []) {
      counts.cards += 1;
      const id = sourceId(row.id);
      const topicId = mappedId('topic', row.topic_id);
      const question = cleanText(row.question);
      const answer = cleanText(row.answer);
      const duplicate = duplicateKey('flashcards', row);
      if (duplicate) cardDuplicates.set(duplicate, (cardDuplicates.get(duplicate) ?? 0) + 1);
      if (!id) {
        addAnomaly('missing-field', 'flashcards', null, 'Missing numeric id.');
        continue;
      }
      if (!nodeIds.has(topicId)) {
        addAnomaly('orphan', 'flashcards', id, `Topic ${sourceId(row.topic_id)} does not exist.`);
        continue;
      }
      if (!question.text.trim() || !answer.text.trim()) {
        addAnomaly('missing-field', 'flashcards', id, 'Question or answer is empty.');
        continue;
      }
      if (question.oddEncoding || answer.oddEncoding) {
        addAnomaly('odd-encoding', 'flashcards', id, 'Question or answer contains replacement/mojibake characters.');
      }

      const rawEf = asFiniteNumber(row.ease_factor);
      let easeFactor = rawEf ?? 2.5;
      if (rawEf === null || rawEf < 1.3) {
        addAnomaly('invalid-number', 'flashcards', id, `ease_factor ${rawEf === null ? 'is missing' : 'is below 1.3'}; using ${rawEf === null ? 2.5 : 1.3}.`);
        easeFactor = rawEf === null ? 2.5 : 1.3;
      }
      const rawInterval = asFiniteNumber(row.interval);
      let intervalDays = rawInterval ?? 0;
      if (rawInterval === null || rawInterval < 0) {
        addAnomaly('invalid-number', 'flashcards', id, 'interval is missing or negative; using 0.');
        intervalDays = 0;
      }
      const rawReps = asInt(row.repetitions, 0);
      if (rawReps < 0) addAnomaly('invalid-number', 'flashcards', id, 'repetitions is negative; using 0.');
      const dueAt = parseLegacyDate(row.due_date);
      if (dueAt === null) addAnomaly('invalid-date', 'flashcards', id, 'due_date is missing or invalid; using now.');
      const createdAt = parseLegacyDate(row.created_at);
      if (createdAt === null && asString(row.created_at).trim()) {
        addAnomaly('invalid-date', 'flashcards', id, 'created_at is invalid; using now.');
      }
      const media = cardMedia(row, mediaIndex);
      if (!media.front && asString(row.front_image_data_url ?? row.front_image).trim()) {
        addAnomaly('unsupported-media', 'flashcards', id, 'Front media is not a supported image data URL.');
      }
      if (!media.back && asString(row.back_image_data_url ?? row.back_image).trim()) {
        addAnomaly('unsupported-media', 'flashcards', id, 'Back media is not a supported image data URL.');
      }
      if (media.front) mapped.media += 1;
      if (media.back) mapped.media += 1;

      const tags = cardTags(row, tagIndex);
      mapped.tags += tags.length;
      const card: FlashcardItem = {
        id: mappedId('card', id),
        topicId,
        front: question.text,
        back: answer.text,
        frontImageDataUrl: media.front,
        backImageDataUrl: media.back,
        tags,
        easeFactor,
        intervalDays,
        repetitions: Math.max(0, rawReps),
        lapses: failCounts.get(id) ?? 0,
        learningStep: 0,
        dueAt: dueAt ?? now,
        suspended: false,
        createdAt: createdAt ?? now,
        updatedAt: now,
        legacyJson: legacyJson(row, 'flashcards', unknownColumns.flashcards ?? []),
      };
      cards.push(card);
      cardById.set(card.id, card);
      mapped.cards += 1;
    }

    for (const row of reviews?.rows ?? []) {
      const id = sourceId(row.id);
      const rating = asInt(row.quality_rating, -1);
      const cardId = mappedId('card', row.flashcard_id);
      if (!id) {
        addAnomaly('missing-field', 'review_logs', null, 'Missing numeric id.');
        continue;
      }
      const card = cardById.get(cardId);
      if (!card) {
        addAnomaly('orphan', 'review_logs', id, `Card ${sourceId(row.flashcard_id)} does not exist.`);
        continue;
      }
      if (rating < 0 || rating > 3) {
        addAnomaly('invalid-rating', 'review_logs', id, `quality_rating ${asString(row.quality_rating)} is outside 0-3.`);
        continue;
      }
      const timestamp = parseLegacyDate(row.reviewed_at);
      if (timestamp === null) {
        addAnomaly('invalid-date', 'review_logs', id, 'reviewed_at is missing or invalid.');
        continue;
      }
      // StudyFlash stores only the timestamp and rating per review. The
      // interval/ease snapshot fields are not in the source, so the card's
      // current values are the closest non-fabricated approximation.
      reviewLog.push({
        id: mappedId('review', id),
        cardId,
        topicId: card.topicId,
        rating: rating as ReviewLogEntry['rating'],
        timestamp,
        elapsedMs: 0,
        prevIntervalDays: 0,
        nextIntervalDays: card.intervalDays,
        prevEaseFactor: card.easeFactor,
        nextEaseFactor: card.easeFactor,
        prevReps: 0,
        nextReps: card.repetitions,
        prevLapses: 0,
        legacyJson: legacyJson(row, 'review_logs', unknownColumns.review_logs ?? []),
      });
      mapped.reviews += 1;
    }

    const sessions = tables.get('study_sessions');
    for (const row of sessions?.rows ?? []) {
      counts.sessions += 1;
      const id = sourceId(row.id);
      if (!id) {
        addAnomaly('missing-field', 'study_sessions', null, 'Missing numeric id.');
        continue;
      }
      legacySessions.push({
        id: mappedId('session', id),
        rawJson: JSON.stringify(row),
      });
      mapped.sessions += 1;
    }

    if (mediaIndex.count > 0) {
      const attached = mediaIndex.front.size + mediaIndex.back.size;
      if (attached < mediaIndex.count) {
        addAnomaly(
          'unsupported-media',
          'media',
          null,
          `${mediaIndex.count - attached} media row(s) were not attached (unsupported side/path or missing card).`,
        );
      }
    }

    const duplicates: FlashcardsImportDuplicate[] = [];
    const pushDuplicates = (table: string, map: Map<string, number>): void => {
      for (const [key, count] of map) {
        if (count < 2 || duplicates.length >= MAX_DUPLICATES) continue;
        duplicates.push({ table, key, count });
      }
    };
    pushDuplicates('nodes', nodeDuplicates);
    pushDuplicates('flashcards', cardDuplicates);
    pushDuplicates('review_logs', reviewDuplicates);

    const canImport =
      mapped.years + mapped.semesters + mapped.courses + mapped.topics + mapped.cards + mapped.reviews + mapped.sessions > 0;

    return {
      nodes,
      cards,
      reviewLog,
      settings: { ...DEFAULT_SETTINGS },
      legacySessions,
      counts,
      mapped,
      anomalies,
      duplicates,
      unknownColumns,
      canImport,
      sampleCardIds: cards.slice(0, 10).map((card) => card.id),
    };
  } finally {
    db.close();
  }
}

export { formatLegacyDate };
