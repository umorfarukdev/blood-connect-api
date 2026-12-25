import type { NextFunction, Request, Response, RequestHandler } from "express";
type AsyncHandler = (req: Request, res: Response, next: NextFunction) => Promise<unknown>;
/** Forwards rejected promises from async handlers to the error handler. */
export declare function asyncHandler(handler: AsyncHandler): RequestHandler;
export {};
