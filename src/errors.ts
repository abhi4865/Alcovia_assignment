// src/errors.ts
export type ErrorCode = "forbidden" | "not_found" | "invalid_request" | "needs_clarification";

export class ToolError extends Error {
  constructor(
    public readonly code: ErrorCode,
    message: string,
  ) {
    super(message);
  }
}

export const forbidden = (msg: string) => new ToolError("forbidden", msg);
export const notFound = (msg: string) => new ToolError("not_found", msg);
export const invalid = (msg: string) => new ToolError("invalid_request", msg);
export const clarify = (msg: string) => new ToolError("needs_clarification", msg);
