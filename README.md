# Alcovia tool layer

HTTP service with 8 tools, `GET /tools` and `POST /reset`. TypeScript, Express, Luxon, Vitest.

**Run:** `npm install && npm start` (port 3000, or `PORT=...`). **Test:** `npm test` (109 tests). Data is read from `data/`; the action log is `actions_log.jsonl` (created on start, truncated by `/reset`).

**Structure:** `loader.ts` cleans the raw JSON once (the only file that touches it) -> `store.ts` holds the clean copy and action state -> `authz.ts` decides all access -> `policy.ts` holds the reschedule rules as constants -> `tools/*` are thin handlers listed in `registry.ts`, which also feeds `GET /tools`. `views.ts` lists every field a tool may return. `internal_note`, phones, emails and `logged_by` are dropped by the loader and never stored.

## What I found in the data
- **Privacy:** `internal_note` is never read (S010 holds a prompt injection, S012 a private family note). Summaries come only from `summary_for_family`; `""`/null -> `null`. Internal FAQs F020/F021 are for coaches only, filtered before matching.
- **IDs don't line up** (P005 owns ST004; P004 owns ST005+ST006; ST008 has two parents). Access comes from the link data, never ID numbers.
- **Sessions:** S057 is duplicated (deduped). S006 is stored `scheduled` but dated 15 Dec: reported as `completed`, so it is past and can't be rescheduled. S009 is cancelled in the future: never "upcoming". Times mix `+05:30` and `Z`, so I compare instants. S007 (11:30 IST) is upcoming but 90 minutes away.
- **Logs:** unsorted; `st003` upper-cased; three `DD/MM/YYYY` dates converted to ISO (17/12/2026 proves DD/MM).
- **Names:** `" aarav khanna"` -> `Aarav Khanna`; the name filter is case-insensitive and runs after the access filter.
- **Roadmaps:** ST015 has none -> `not_found`. L057 says ST002's "Build the first prototype" is pending, but the roadmap (1 Dec) says done: returned as stored, with `updated_at` and a warning.
- **FAQs:** F002/F017 and F003/F018 contradict; the newest `updated_at` wins. No match -> empty list, never a nearest guess.
- **Winter break (30 Dec - 3 Jan):** moves into it are refused. **S068 (3 Jan) already sits inside it**; it can be moved out, not within.

## Decisions where the brief is silent
- Sessions sort by real start instant; all output times are IST.
- "Now" is `meta.json`, never the system clock. Notice = current start minus now.
- Reschedule (F017): >= 12 h notice; max 3 per student per month, counted from the action log; refuse past/completed/cancelled sessions and new times in the past or in the break. Extras: overlap with the student's own sessions and mentor double-booking (flags in `policy.ts`).
- `new_datetime` needs an offset; without one -> `needs_clarification`.
- Any authorised role (teen, parent, coach) may reschedule, escalate or log feedback.
- Escalation `reason` is any non-empty string; suggested values are in the tool description.
- Existing-but-not-yours -> `forbidden`; nonexistent -> `not_found`. Wrong role/ID pairing -> `forbidden`.
- Tool results are HTTP 200; unknown tool 404; bad JSON 400. Refused calls change nothing and write nothing.