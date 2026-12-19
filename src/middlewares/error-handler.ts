import type { NextFunction, Request, Response } from "express";
import { AppError } from "../lib/app-error.ts";

export function notFoundHandler(req: Request, res: Response): void {
  res.status(404).json({
    success: false,
    message: `Route not found: ${req.method} ${req.originalUrl}`,
  });
}

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
): void {
  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      success: false,
      message: err.message,
      ...(err.errors ? { errors: err.errors } : {}),
    });
    return;
  }

  // express.json() raises SyntaxError for malformed JSON bodies.
  if (err instanceof SyntaxError) {
    res.status(400).json({
      success: false,
      message: "Invalid JSON in request body.",
    });
    return;
  }

  console.error(err);
  res.status(500).json({
    success: false,
    message: "Internal server error.",
  });
}
