// Express 4 wrapper so rejected async controllers reach errorHandler cleanly
export function asyncHandler(fn) {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}
