# Alcovia tool layer

HTTP service with 8 tools, `GET /tools` and `POST /reset`. TypeScript, Express, Luxon, Vitest.

**Run:** `npm install && npm start` (port 3000, or `PORT=...`). **Test:** `npm test` (109 tests). Data is read from `data/`; the action log is `actions_log.jsonl` in the working directory (created on start, truncated by `/reset`).

## How it is built
`loader.ts` cleans the raw JSON once (the only file that touches it) -> `store.ts` holds the clean copy and the action state -> `authz.ts` decides all access -> `policy.ts` holds the reschedule rules as constants -> `tools/*` are thin handlers, listed in `registry.ts`, which also feeds `GET /tools`. `views.ts` lists every field a tool may return, so a private field cannot slip out by accident. `internal_note`, phones, emails and `logged_by` are dropped by the loader and never stored.

## What I found in the data, and what I did
- **Privacy traps:** `internal_note` is never read (S010 holds a prompt injection, S012 a private family note); summaries come only from `summary_for_family`, with `""`/null -> `null`. Internal FAQs F020/F021 are visible to coaches only, filtered *before* matching.
- **IDs do not line up** (P005 owns ST004; P004 owns ST005+ST006; ST008 has two parents). Access comes from the link data: parent = linked in both `students.json` and `parents.json`; coach = listed in `coaches.json` and set as the student's `coach_id`; teen = self.
- **Sessions:** S057 is duplicated (deduped by id). S006 is stored `scheduled` but dated 15 Dec: reported as `completed`, so it is past and cannot be rescheduled. S009 is cancelled in the future: never "upcoming". Times mix `+05:30` and `Z`; everything is compared as instants. S007 (06:00Z = 11:30 IST) is upcoming but only 90 minutes away.
- **Progress logs:** unsorted; `st003` upper-cased; three `DD/MM/YYYY` dates converted to ISO, assuming DD/MM (17/12/2026 cannot be MM/DD). A row with an unreadable date is dropped, not guessed.
- **Names:** `" aarav khanna"` -> `Aarav Khanna`; the name filter is case-insensitive and runs after the access filter, so it cannot reveal other families.
- **Roadmaps:** ST015 has none -> `not_found`. L057 (18 Dec) says ST002's "Build the first prototype" is pending but the roadmap (1 Dec) says done: returned as stored, with `updated_at`, plus a `warning` on the milestone and a top-level `warnings` list.
- **FAQs:** F002/F017 and F003/F018 contradict each other; the newest `updated_at` wins and the older one is never returned. Search is keyword-based (stopwords, light stemming, 5 synonyms); a result must match at least 60% of the query's content words, and at least one in its question, otherwise the answer is an empty list, never a nearest guess.
- **Winter break (F016, 30 Dec - 3 Jan):** a move into it is refused. **S068 (ST015, 3 Jan) already sits inside it**; it can be moved *out* but not within.

## Decisions where the brief is silent
- Sessions sort by real start instant; all output times are IST (`+05:30`).
- "Now" is `meta.json`, never the system clock (a test greps `src/` for clock calls). Notice = current start minus now.
- Reschedule rules (F017): >= 12 h notice (exactly 12 h is allowed); max 3 per student per calendar month (IST), counted from successful actions in the action log, so `/reset` restores the allowance; refuse past/completed/cancelled sessions, a new time that is not in the future, equal to the current time, or inside the break. Extras: overlap with the student's other sessions, and mentor double-booking (message deliberately vague so it cannot reveal another family's session). Both are flags in `policy.ts`. A new time less than 12 h away is allowed, as the rule is about notice for the *original* slot.
- `new_datetime` needs an explicit offset; without one -> `needs_clarification`. Garbage -> `invalid_request`.
- Any authorised role (teen, parent, coach) may reschedule, escalate or log feedback. Paused students are treated like active ones.
- `reason` for escalation is any short non-empty string; suggested values are in the tool description.
- Existing-but-not-yours -> `forbidden`; nonexistent -> `not_found`. Unknown caller or wrong role/ID pairing -> `forbidden` (so identities cannot be probed). Omitted `student_id`: teen -> self, parent with one child -> that child, otherwise `needs_clarification` listing only the caller's own IDs.
- HTTP: every tool result, success or error, is 200. Unknown tool -> 404; unparseable or non-object body -> 400; crashes -> 500 with a generic message.
- `GET /tools` returns `{ "tools": [{ name, description, input_schema }] }`.
- Refused calls change nothing and write nothing: all checks run before the single mutation.

## Not done
Auth is taken as given (`caller_id` + `role` are trusted from the app). No persistence beyond the log file. FAQ search is deliberately simple, not semantic.
"# Alcovia_assignment" 
