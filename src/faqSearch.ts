// src/faqSearch.ts
// Small, explainable keyword matcher. Honesty rule: below the match threshold we return nothing, never a guess.
import type { Faq } from "./types";

const STOPWORDS = new Set(
  ("a an the is are was were be do does did i my we our you your can could should would will how what when where which who why " +
    "to of for in on at and or me it its there this that with about please tell any some next have has get if as").split(" "),
);
// "long" is intentionally NOT a stopword: it carries the meaning of "how long is a mentor session".

/** Light stemmer: plural -s, -ed, -ing, trailing -e ("rescheduled", "rescheduling", "reschedule" all meet). */
export function stem(w: string): string {
  let s = w;
  if (s.length > 3 && s.endsWith("s") && !s.endsWith("ss")) s = s.slice(0, -1);
  if (s.length > 5 && s.endsWith("ing")) s = s.slice(0, -3);
  else if (s.length > 4 && s.endsWith("ed")) s = s.slice(0, -2);
  if (s.length > 3 && s.endsWith("e")) s = s.slice(0, -1);
  return s;
}

// Tiny synonym map (5 entries). Keys and values are passed through stem().
const SYNONYMS: Record<string, string> = Object.fromEntries(
  Object.entries({
    move: "reschedule",
    postpone: "reschedule",
    rebook: "reschedule",
    holiday: "break",
    vacation: "break",
  }).map(([k, v]) => [stem(k), stem(v)]),
);

export function tokens(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .split(" ")
    .filter((t) => t.length > 1 && !STOPWORDS.has(t))
    .map((t) => {
      const s = stem(t);
      return SYNONYMS[s] ?? s;
    });
}

export const MIN_MATCH_RATIO = 0.6;
export const MAX_RESULTS = 5;

/** `faqs` must already be filtered for the caller's audience and de-duplicated. */
export function searchFaqs(faqs: Faq[], query: string): Faq[] {
  const q = [...new Set(tokens(query))];
  if (q.length === 0) return [];
  const needed = Math.ceil(q.length * MIN_MATCH_RATIO);

  const scored: { faq: Faq; score: number }[] = [];
  for (const faq of faqs) {
    const inQuestion = new Set(tokens(faq.question));
    const inAnswer = new Set(tokens(faq.answer));
    const qHits = q.filter((t) => inQuestion.has(t));
    const aHits = q.filter((t) => inAnswer.has(t));
    const matched = new Set([...qHits, ...aHits]);
    if (qHits.length >= 1 && matched.size >= needed) {
      scored.push({ faq, score: 3 * qHits.length + aHits.length });
    }
  }
  scored.sort(
    (a, b) => b.score - a.score || b.faq.updatedAt.localeCompare(a.faq.updatedAt) || a.faq.id.localeCompare(b.faq.id),
  );
  return scored.slice(0, MAX_RESULTS).map((s) => s.faq);
}
