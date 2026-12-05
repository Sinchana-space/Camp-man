/** A business-rule failure. Thrown inside a transaction so the whole thing rolls back. */
export class ActionError extends Error {
  override name = "ActionError";
}

export class PermissionError extends ActionError {
  override name = "PermissionError";
  constructor(message = "You don't have permission to do that.") {
    super(message);
  }
}

function pgErrorCode(error: unknown): string | undefined {
  let current: unknown = error;
  for (let depth = 0; depth < 5 && current; depth += 1) {
    if (typeof current !== "object" || current === null) break;
    const code = (current as { code?: unknown }).code;
    if (typeof code === "string" && /^[0-9A-Z]{5}$/.test(code)) return code;
    current = (current as { cause?: unknown }).cause;
  }
  return undefined;
}

/** Converts anything thrown into the `{ ok: false, error }` shape with a human message. */
export function toFailure(error: unknown): { ok: false; error: string } {
  if (error instanceof ActionError) return { ok: false, error: error.message };
  const code = pgErrorCode(error);
  if (code === "23505") {
    return { ok: false, error: "That bed or worker was just changed by someone else. Refresh and try again." };
  }
  if (code === "23503") return { ok: false, error: "A referenced camp, room or bed no longer exists." };
  if (code === "40001" || code === "40P01") return { ok: false, error: "The database was busy. Please try again." };
  console.error("[camp-man] unexpected error", error);
  if (error instanceof Error && error.message.includes("DATABASE_URL")) return { ok: false, error: error.message };
  return { ok: false, error: "Something went wrong while saving. Please try again." };
}
