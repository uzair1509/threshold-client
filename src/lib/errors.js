/**
 * Postgres/PostgREST error text (table names, constraints, SQL
 * fragments) is for developers, not students — and it's a free map
 * of the schema for anyone poking at the network tab. Log the real
 * error for debugging; show the caller's safe, contextual fallback.
 */
export function friendlyError(e, fallback = 'Something went wrong. Try again.') {
  console.error(e)
  return fallback
}
