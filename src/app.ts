// src/app.ts
import express, { type ErrorRequestHandler, type Request, type Response } from "express";
import { join } from "node:path";
import { identify } from "./authz";
import { ToolError, type ErrorCode } from "./errors";
import { findTool, toolManifest } from "./registry";
import { Store } from "./store";
import { ROLES, type Args, type Role } from "./types";

export interface AppOptions {
  dataDir?: string;
  logPath?: string;
}

const fail = (code: ErrorCode | "internal_error", message: string) => ({ ok: false, error: { code, message } });
const isPlainObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** Factory so tests get isolated state and their own log file. */
export function createApp(opts: AppOptions = {}) {
  const dataDir = opts.dataDir ?? process.env.DATA_DIR ?? join(process.cwd(), "data");
  const logPath = opts.logPath ?? process.env.ACTIONS_LOG ?? join(process.cwd(), "actions_log.jsonl");
  const store = new Store(dataDir, logPath);
  const app = express();
  app.disable("x-powered-by");
  app.use(express.json({ limit: "100kb" }));

  app.get("/tools", (_req, res) => {
    res.json({ tools: toolManifest() });
  });

  app.post("/reset", (_req, res) => {
    store.reset();
    res.json({ ok: true, data: { reset: true } });
  });

  app.post("/tools/:name", (req: Request, res: Response) => {
    const tool = findTool(String(req.params.name));
    if (!tool) return void res.status(404).json(fail("not_found", `Unknown tool '${req.params.name}'. See GET /tools.`));

    const body: unknown = req.body;
    if (!isPlainObject(body)) return void res.status(400).json(fail("invalid_request", "Request body must be a JSON object."));

    // Everything below is a tool-level result: HTTP 200 with ok true/false.
    const { caller_id, role, args } = body;
    if (typeof caller_id !== "string" || caller_id.trim() === "") {
      return void res.json(fail("invalid_request", "'caller_id' is required and must be a non-empty string."));
    }
    if (typeof role !== "string" || !(ROLES as readonly string[]).includes(role)) {
      return void res.json(fail("invalid_request", "'role' must be one of: teen, parent, coach."));
    }
    if (args !== undefined && args !== null && !isPlainObject(args)) {
      return void res.json(fail("invalid_request", "'args' must be an object."));
    }

    try {
      const caller = identify(store, role as Role, caller_id);
      const data = tool.handler({ store, caller }, (args ?? {}) as Args);
      res.json({ ok: true, data });
    } catch (e) {
      if (e instanceof ToolError) return void res.json(fail(e.code, e.message));
      console.error(e); // details stay in the server log, never in the response
      res.status(500).json(fail("internal_error", "Something went wrong on the server."));
    }
  });

  app.use((_req, res) => {
    res.status(404).json(fail("not_found", "No such endpoint."));
  });

  const onError: ErrorRequestHandler = (err, _req, res, _next) => {
    const status = typeof err?.status === "number" && err.status >= 400 && err.status < 500 ? err.status : 500;
    if (status === 500) {
      console.error(err);
      return void res.status(500).json(fail("internal_error", "Something went wrong on the server."));
    }
    res.status(status).json(fail("invalid_request", "The request body is not valid JSON or is too large."));
  };
  app.use(onError);

  return { app, store };
}
