export function sessionFailure(error: unknown) {
  const unavailable = new Set(['ENOTFOUND','EAI_AGAIN','ECONNREFUSED','ECONNRESET','ETIMEDOUT','ENETUNREACH','EHOSTUNREACH','08001','08006','57P01','57P03','53300','28P01']);
  let cause: any = error;
  for (let depth = 0; cause && depth < 8; depth++, cause = cause.cause) {
    if (unavailable.has(cause.code)) return {
      status: 503, code: 'DATABASE_UNAVAILABLE',
      error: 'The database is currently unavailable. Your sign-in is valid, but the workspace cannot load. Please try again after the database connection is restored.',
    };
  }
  return { status: 500, code: 'SESSION_SETUP_FAILED', error: 'Your workspace session could not be loaded. Please try again.' };
}
