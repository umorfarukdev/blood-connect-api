import { AppError } from "../../lib/app-error.ts";
import type { ChatMessage, ChatRequest, ChatRole } from "./chatbot.types.ts";

const MAX_MESSAGE_LENGTH = 2000;
const MAX_HISTORY_MESSAGES = 12;
const ALLOWED_ROLES: readonly ChatRole[] = ["donor", "volunteer", "admin"];

type FieldErrors = Record<string, string>;

function asRecord(value: unknown, message: string): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new AppError(400, message);
  }
  return value as Record<string, unknown>;
}

function readPlainText(
  value: unknown,
  field: string,
  errors: FieldErrors,
): string | undefined {
  if (value === undefined || value === null) {
    return undefined;
  }
  if (typeof value !== "string") {
    errors[field] = `${field} must be a string.`;
    return undefined;
  }
  const trimmed = value.trim();
  if (trimmed === "") {
    return undefined;
  }
  if (trimmed.length > MAX_MESSAGE_LENGTH) {
    errors[field] = `${field} must be at most ${MAX_MESSAGE_LENGTH} characters.`;
    return undefined;
  }
  return trimmed;
}

function readHistory(
  value: unknown,
  errors: FieldErrors,
): ChatMessage[] | undefined {
  if (value === undefined || value === null) {
    return undefined;
  }
  if (!Array.isArray(value)) {
    errors.history = "history must be an array of messages.";
    return undefined;
  }
  if (value.length > MAX_HISTORY_MESSAGES) {
    errors.history = `history must contain at most ${MAX_HISTORY_MESSAGES} messages.`;
    return undefined;
  }

  const messages: ChatMessage[] = [];
  for (const item of value) {
    if (typeof item !== "object" || item === null) {
      errors.history = "Each history entry must be an object.";
      return undefined;
    }
    const entry = item as Record<string, unknown>;
    if (entry.role !== "user" && entry.role !== "assistant") {
      errors.history = 'Each history entry role must be "user" or "assistant".';
      return undefined;
    }
    if (typeof entry.content !== "string" || entry.content.trim() === "") {
      errors.history = "Each history entry needs non-empty content.";
      return undefined;
    }
    if (entry.content.length > MAX_MESSAGE_LENGTH) {
      errors.history = `History entries must be at most ${MAX_MESSAGE_LENGTH} characters.`;
      return undefined;
    }
    messages.push({ role: entry.role, content: entry.content.trim() });
  }
  return messages;
}

/**
 * Optional role hint used only to tailor guidance text. It is validated
 * here and never grants access to anything — all FAQ answers are static.
 */
function readRole(value: unknown, errors: FieldErrors): ChatRole | undefined {
  if (value === undefined || value === null) {
    return undefined;
  }
  if (
    typeof value !== "string" ||
    !ALLOWED_ROLES.includes(value as ChatRole)
  ) {
    errors.role = 'role must be "donor", "volunteer", or "admin" when provided.';
    return undefined;
  }
  return value as ChatRole;
}

/** Validates the chatbot request body or throws a 400 AppError. */
export function parseChatBody(body: unknown): ChatRequest {
  const record = asRecord(body, "Request body must be an object.");
  const errors: FieldErrors = {};

  const message = readPlainText(record.message, "message", errors);
  if (message === undefined) {
    errors.message = errors.message ?? "message is required and cannot be empty.";
  }
  const history = readHistory(record.history, errors);
  const role = readRole(record.role, errors);

  if (Object.keys(errors).length > 0) {
    throw new AppError(400, "Invalid chat request.", errors);
  }

  return { message: message as string, history: history ?? [], role };
}
