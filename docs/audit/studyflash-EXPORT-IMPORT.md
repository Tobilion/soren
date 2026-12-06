# StudyFlash export to Soren import (Phase 9f)

Status: **source formats READ; parser and tests RAN; real-data branch NONE**.

## Real-data status

No source path was pasted in the Phase 9f request (`<PASTE PATH or NONE>` was left
literal). The Phase 9 source at
`C:\Users\tobil\Desktop\Projects\StudyFlash\server\studyflash.db` was already read
read-only in Phase 9 and contains 2 years, 2 semesters, 2 courses, 2 topics,
**0 cards, 0 reviews and 0 sessions**. No real import was run in 9f, and no
database, export, copy or backup was committed.

If a different StudyFlash database has the real cards, use the DB import path
(Flashcards -> Library -> Import StudyFlash) rather than CSV/TSV: it preserves
the year/semester/course/topic hierarchy, review history and scheduling fields.

## How to export from StudyFlash

The original app exposes two export buttons and no JSON export.

1. Start the API and web app. Either run `Play StudyFlash.bat` in the project
   root, or use two terminals:

   ```bash
   cd C:\Users\tobil\Desktop\Projects\StudyFlash\server
   npm start

   cd C:\Users\tobil\Desktop\Projects\StudyFlash\client
   npm run dev
   ```

2. Open `http://localhost:5173`.
3. Browse to a semester, course or topic. The **Export CSV** and **Export Anki**
   buttons are in the scope header (and in a topic view).
4. The browser downloads:
   - `studyflash-export.csv`
   - `studyflash-anki.txt`

The same data is available directly while the API is running:

- `http://localhost:4000/api/export/csv`
- `http://localhost:4000/api/export/anki`

Both routes accept one scope parameter: `year_id`, `semester_id`, `course_id` or
`topic_id` (the first one present wins). With no parameter they export every
card.

### CSV format

```
question,answer,topic,course,semester,year
"What is 2 + 2?","4","Algorithms","CSC 301","Alpha","300 Level"
```

- UTF-8, CRLF line endings, RFC-4180 quoting (`""` escapes a quote).
- One row per card; the hierarchy columns repeat on every row.
- Empty card text is exported as an empty field.

### Anki TSV format

```
What is 2 + 2?	4
Line one<br>line two	Answer with a    tab replaced by spaces
```

- Tab-separated, two columns, **no header**.
- Newlines inside a card become `<br>`; tabs become spaces.
- This is the format Anki imports as Front/Back.

### JSON

There is no JSON export button. `GET /api/snapshot` returns the full dataset used
by the PWA's offline cache, but it is an internal cache, not an export, and Soren
does not import it. No JSON importer was added because the original does not
export JSON.

## What Soren accepts after Phase 9f

The Flashcards -> Library -> **CSV** dialog now auto-detects three formats:

| Format | Detection | Mapping | Limits |
|---|---|---|---|
| Soren CSV | Header `front,back,tags` | front, back, tags | Existing format. |
| StudyFlash CSV | Header `question,answer,...` | `question` -> front, `answer` -> back; `year`, `semester`, `course`, `topic` become tags such as `year:300_Level`, `semester:Alpha`, `course:CSC_301`, `topic:Algorithms` | All rows go into the selected target topic; the hierarchy is flattened into tags. Use the DB import for the real hierarchy. |
| Anki TSV | First non-empty line contains a tab and is not a CSV header | First two columns -> front/back; `<br>` -> newline; optional third column -> tags | Tabs that StudyFlash replaced with spaces cannot be recovered. |

The dialog is paste-only. Open the downloaded `.csv` or `.txt` file in a text
editor, copy its contents, and paste it into the dialog. The status line shows
the detected format, for example `3 valid rows ready (StudyFlash CSV)`.

## Tests (RAN)

`src/modules/flashcards/__tests__/csv.test.ts` covers:

- the existing Soren CSV round-trip, BOM, CRLF and quoted fields;
- StudyFlash CSV with quoted commas/quotes and hierarchy tags;
- Anki TSV with an optional header and `<br>` restoration;
- auto-detection of CSV, StudyFlash CSV and Anki TSV;
- malformed TSV rows with 1-based line numbers.

`src/main/flashcards/importManager.test.ts` additionally asserts that the DB
import preserves the source `easeFactor`, `intervalDays`, `repetitions` and
`dueAt` until a review is explicitly saved.

## Manual verification

1. Export a topic from StudyFlash as CSV.
2. In Soren: Flashcards -> Library -> CSV, select the target topic, paste the CSV.
3. Expect `N valid rows ready (StudyFlash CSV)` and no bad rows.
4. Import; the cards appear in the target topic with `year:...`, `semester:...`,
   `course:...` and `topic:...` tags.
5. Repeat with the Anki `.txt`; expect `N valid rows ready (Anki TSV)` and line
   breaks restored in the card text.
6. For a full migration with review history, use **Import StudyFlash** with the
   database instead.
