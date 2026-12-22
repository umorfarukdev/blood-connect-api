/** Escapes a user-supplied string so it can be embedded in a RegExp safely. */
export function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
