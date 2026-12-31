import { Prisma } from "@prisma/client";
import { describe, expect, it, vi } from "vitest";
import { TeamAccessDenied } from "./access";
import { trainingErrorMessage } from "./training-errors";
describe("training error messages", () => {
  it("shows our own messages and never database, parsing or runtime text", () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(trainingErrorMessage(new Error("Lesson not found."))).toBe("Lesson not found.");
    expect(trainingErrorMessage(new TeamAccessDenied())).toMatch(/Ask a manager/);
    const hidden = [new Prisma.PrismaClientKnownRequestError("Invalid `teamLesson.update()`", { code: "P2025", clientVersion: "5" }),
      new Prisma.PrismaClientValidationError("Argument `body` is missing", { clientVersion: "5" }),
      new Prisma.PrismaClientInitializationError("Can't reach db.example:5432", "5"), new SyntaxError("Unexpected token"), new TypeError("x is undefined"), "text"];
    for (const error of hidden) expect(trainingErrorMessage(error)).toBe("Something went wrong on our side. Try again in a minute.");
    expect(log).toHaveBeenCalledTimes(hidden.length);
    log.mockRestore();
  });
});
