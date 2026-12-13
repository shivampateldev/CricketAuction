import { Request, Response, NextFunction, RequestHandler } from "express";

// Express 4 does not catch rejected promises/thrown errors from async route
// handlers — an uncaught one becomes an unhandled promise rejection, which
// crashes the whole process (Node 15+ default behavior), not just the request.
// Every controller method must be wrapped in this so a thrown AppError reaches
// errorHandler instead of taking the server down.
export const asyncHandler =
  (fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>): RequestHandler =>
  (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
