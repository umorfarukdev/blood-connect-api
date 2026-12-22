/** Forwards rejected promises from async handlers to the error handler. */
export function asyncHandler(handler) {
    return (req, res, next) => {
        handler(req, res, next).catch(next);
    };
}
