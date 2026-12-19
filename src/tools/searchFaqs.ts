// src/tools/searchFaqs.ts
import { canSeeInternalFaqs } from "../authz";
import { searchFaqs as search } from "../faqSearch";
import type { ToolDef } from "../types";
import { str } from "../validate";

export const searchFaqs: ToolDef = {
  name: "search_faqs",
  description:
    "Search the programme FAQs (fees, refunds, reschedule rules, winter break, mentors, workshops, pausing, app, support hours...). " +
    "Pass the user's question as `query`. Returns up to 5 matching entries, best first, each with updated_at. " +
    "An EMPTY list means the FAQs do not cover the question: tell the user you do not have that information (offer escalate_to_coach) - " +
    "never answer from a loosely related entry or from memory. Outdated entries that contradict a newer one are already removed, " +
    "and coach-only internal entries are returned to coaches only. Answer using the returned text; do not add policy details it does not state.",
  input_schema: {
    type: "object",
    properties: { query: { type: "string", description: "The question or keywords, e.g. 'refund policy'." } },
    required: ["query"],
    additionalProperties: false,
  },
  handler({ store, caller }, args) {
    const query = str(args, "query", 300);
    const visible = store.faqs.filter((f) => f.audience === "all" || canSeeInternalFaqs(caller)); // filter BEFORE matching
    return {
      results: search(visible, query).map((f) => ({
        faq_id: f.id,
        question: f.question,
        answer: f.answer,
        updated_at: f.updatedAt,
      })),
    };
  },
};
