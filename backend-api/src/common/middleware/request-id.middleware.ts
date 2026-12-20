import { Injectable, NestMiddleware } from "@nestjs/common";
import { randomUUID } from "crypto";
import { NextFunction, Request, Response } from "express";

declare module "express" {
  interface Request {
    requestId: string;
  }
}

/**
 * Every request gets one id, honoring an inbound X-Request-Id if a trusted
 * upstream (e.g. admin-web's BFF) already set one, otherwise minting a fresh
 * one. Echoed back on the response header and threaded into the error
 * envelope + audit log so a report of "it broke" can be traced to one row in
 * the logs without guessing by timestamp.
 */
@Injectable()
export class RequestIdMiddleware implements NestMiddleware {
  use(req: Request, res: Response, next: NextFunction) {
    const incoming = req.headers["x-request-id"];
    const id = (Array.isArray(incoming) ? incoming[0] : incoming) || randomUUID();
    req.requestId = id;
    res.setHeader("X-Request-Id", id);
    next();
  }
}
