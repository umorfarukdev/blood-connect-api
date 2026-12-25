import type { Request, Response } from "express";
/**
 * POST /payment - saves a payment record.
 * Identity (id/name/email) is taken from `req.authUser`, which requireAuth
 * loaded from MongoDB after verifying the JWT/session - any `userId`,
 * `userName` or `userEmail` in the body is ignored. Status, tranId and
 * currency are always server-set ("pending" / "BDT").
 */
export declare const createPaymentHandler: import("express").RequestHandler<import("express-serve-static-core").ParamsDictionary, any, any, import("qs").ParsedQs, Record<string, any>>;
export declare const getPaymentsHandler: import("express").RequestHandler<import("express-serve-static-core").ParamsDictionary, any, any, import("qs").ParsedQs, Record<string, any>>;
export declare const initiateSslCommerzPaymentHandler: import("express").RequestHandler<import("express-serve-static-core").ParamsDictionary, any, any, import("qs").ParsedQs, Record<string, any>>;
/**
 * Success callback (browser redirect from the gateway).
 * Never trusts the redirect: the transaction is re-validated with the
 * official SSLCommerz validation API and compared against the local record.
 */
export declare const paymentSuccessHandler: (req: Request, res: Response) => Promise<void>;
/**
 * IPN (server-to-server notification from SSLCommerz).
 * Performs full gateway validation for successful transactions and updates
 * the local payment atomically; failure/cancel notices only update records
 * that are not already PAID. Responds with JSON instead of redirecting.
 */
export declare const paymentIpnHandler: (req: Request, res: Response) => Promise<void>;
export declare const paymentFailHandler: (req: Request, res: Response) => Promise<void>;
export declare const paymentCancelHandler: (req: Request, res: Response) => Promise<void>;
export declare const initiatePaymentHandler: import("express").RequestHandler<import("express-serve-static-core").ParamsDictionary, any, any, import("qs").ParsedQs, Record<string, any>>;
export declare const getPaymentStatusHandler: import("express").RequestHandler<import("express-serve-static-core").ParamsDictionary, any, any, import("qs").ParsedQs, Record<string, any>>;
export declare const verifyPaymentCallbackHandler: import("express").RequestHandler<import("express-serve-static-core").ParamsDictionary, any, any, import("qs").ParsedQs, Record<string, any>>;
export declare const getPaymentStatsHandler: import("express").RequestHandler<import("express-serve-static-core").ParamsDictionary, any, any, import("qs").ParsedQs, Record<string, any>>;
