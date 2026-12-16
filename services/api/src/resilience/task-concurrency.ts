import { AuthError } from "../services/auth.service";

export const TASK_CONFLICT_MESSAGE =
  "This task has been modified by another user. " +
  "Refresh the task and try again.";

export interface TaskVersionSnapshot {
  version: number;
}

export const assertExpectedTaskVersion = (
  task: TaskVersionSnapshot,
  expectedVersion?: number
): void => {
  if (expectedVersion === undefined) {
    return;
  }

  if (
    !Number.isSafeInteger(expectedVersion) ||
    expectedVersion < 1
  ) {
    throw new AuthError(
      "Task version must be a positive integer",
      400
    );
  }

  if (task.version !== expectedVersion) {
    throw new AuthError(
      TASK_CONFLICT_MESSAGE,
      409
    );
  }
};

export const createTaskVersionCondition = (
  taskId: string,
  organizationId: string,
  projectId: string,
  version: number
) => ({
  id: taskId,
  organizationId,
  projectId,
  version
});

export const createTaskVersionIncrement = () => ({
  increment: 1
});

export const isConcurrentUpdateError = (
  error: unknown
): boolean => {
  if (
    typeof error !== "object" ||
    error === null ||
    !("code" in error)
  ) {
    return false;
  }

  return (
    error.code === "P2025" ||
    error.code === "P2034"
  );
};

export const throwTaskConflict = (): never => {
  throw new AuthError(
    TASK_CONFLICT_MESSAGE,
    409
  );
};