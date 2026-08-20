import type { ValidationIssue } from "../../shared-types/src";

export interface ValidationResult<Value, Path = string> {
  value: Value | null;
  issues: ValidationIssue<Path>[];
}

export function hasValidationErrors<Path>(
  issues: readonly ValidationIssue<Path>[],
): boolean {
  return issues.some((issue) => issue.severity === "error");
}

export class BoundaryValidationError<Path = string> extends Error {
  constructor(
    message: string,
    readonly issues: readonly ValidationIssue<Path>[],
  ) {
    super(message);
    this.name = "BoundaryValidationError";
  }
}

export function assertValid<Value, Path>(
  result: ValidationResult<Value, Path>,
  message = "Value failed validation",
): Value {
  if (!result.value || hasValidationErrors(result.issues)) {
    throw new BoundaryValidationError(message, result.issues);
  }
  return result.value;
}
