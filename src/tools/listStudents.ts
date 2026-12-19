// src/tools/listStudents.ts
import { accessibleStudentIds } from "../authz";
import type { ToolDef } from "../types";
import { optStr } from "../validate";
import { studentView } from "../views";

export const listStudents: ToolDef = {
  name: "list_students",
  description:
    "List the students the logged-in caller may act for: a teen sees only themselves, a parent sees their linked children, " +
    "a coach sees their assigned students. Call this first whenever you need a student_id (a parent with several children, " +
    "a coach) or want to find a student by name. The optional `name` is a case-insensitive substring filter applied only " +
    "within the caller's own students; if nothing matches you get an empty list (not an error). " +
    "Returns student_id, name, grade, coach_id and status (active or paused). Never returns contact details.",
  input_schema: {
    type: "object",
    properties: {
      name: { type: "string", description: "Optional. Part of a student's name, any letter case, e.g. 'aarav'." },
    },
    additionalProperties: false,
  },
  handler({ store, caller }, args) {
    const name = optStr(args, "name", 100)?.toLowerCase();
    const students = accessibleStudentIds(store, caller) // access first ...
      .map((id) => store.students.get(id)!)
      .filter((s) => !name || s.name.toLowerCase().includes(name)); // ... then the name filter
    return { students: students.map(studentView) };
  },
};
