import { AppError } from "../lib/app-error.js";
export function notFoundHandler(req, res) {
    res.status(404).json({
        success: false,
        message: `Route not found: ${req.method} ${req.originalUrl}`,
    });
}
export function errorHandler(err, _req, res, _next) {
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
