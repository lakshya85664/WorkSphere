import {
  describe,
  expect,
  it
} from "vitest";

import {
  assertExpectedTaskVersion,
  createTaskVersionCondition,
  createTaskVersionIncrement,
  isConcurrentUpdateError,
  throwTaskConflict,
  TASK_CONFLICT_MESSAGE
} from "../task-concurrency";

describe("Task optimistic concurrency control", () => {
  it("accepts the initial version", () => {
    expect(() =>
      assertExpectedTaskVersion({ version: 1 }, 1)
    ).not.toThrow();
  });

  it("accepts a matching updated version", () => {
    expect(() =>
      assertExpectedTaskVersion({ version: 5 }, 5)
    ).not.toThrow();
  });

  it("rejects stale versions", () => {
    expect(() =>
      assertExpectedTaskVersion({ version: 2 }, 1)
    ).toThrow(TASK_CONFLICT_MESSAGE);
  });

  it("rejects future versions", () => {
    expect(() =>
      assertExpectedTaskVersion({ version: 2 }, 3)
    ).toThrow(TASK_CONFLICT_MESSAGE);
  });

  it("supports legacy requests", () => {
    expect(() =>
      assertExpectedTaskVersion({ version: 1 })
    ).not.toThrow();
  });

  it.each([
    0,
    -1,
    1.5,
    NaN,
    Infinity
  ])("rejects invalid version %s", (version) => {
    expect(() =>
      assertExpectedTaskVersion(
        { version: 1 },
        version
      )
    ).toThrow(
      "Task version must be a positive integer"
    );
  });

  it("creates a tenant-scoped condition", () => {
    expect(
      createTaskVersionCondition(
        "task-001",
        "org-001",
        "project-001",
        3
      )
    ).toEqual({
      id: "task-001",
      organizationId: "org-001",
      projectId: "project-001",
      version: 3
    });
  });

  it("creates an atomic version increment", () => {
    expect(
      createTaskVersionIncrement()
    ).toEqual({
      increment: 1
    });
  });

  it("recognizes conditional update conflicts", () => {
    expect(
      isConcurrentUpdateError({ code: "P2025" })
    ).toBe(true);
  });

  it("recognizes transaction write conflicts", () => {
    expect(
      isConcurrentUpdateError({ code: "P2034" })
    ).toBe(true);
  });

  it("rejects unrelated database errors", () => {
    expect(
      isConcurrentUpdateError({ code: "P2002" })
    ).toBe(false);
  });

  it("handles invalid error objects", () => {
    expect(
      isConcurrentUpdateError(null)
    ).toBe(false);

    expect(
      isConcurrentUpdateError("error")
    ).toBe(false);
  });

  it("throws the standard conflict message", () => {
    expect(() =>
      throwTaskConflict()
    ).toThrow(TASK_CONFLICT_MESSAGE);
  });

  it("rejects a second client with a stale snapshot", () => {
    const task = { version: 1 };

    const clientAVersion = 1;
    const clientBVersion = 1;

    assertExpectedTaskVersion(
      task,
      clientAVersion
    );

    task.version += 1;

    expect(task.version).toBe(2);

    expect(() =>
      assertExpectedTaskVersion(
        task,
        clientBVersion
      )
    ).toThrow(TASK_CONFLICT_MESSAGE);
  });
});