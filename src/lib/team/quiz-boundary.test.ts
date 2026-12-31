import { describe, expect, it } from "vitest";
import { scopeTeamQuery } from "./db";

describe("Training quiz tenant boundary", () => {
  for (const model of ["TeamQuizQuestion", "TeamQuizAttempt"]) {
    it(model + " scopes reads and rejects another tenant", () => {
      for (const tenant of ["venue-a", "venue-b"]) {
        expect(scopeTeamQuery(model, "findMany", {}, tenant)).toEqual({where:{restaurantId:tenant}});
        expect(() => scopeTeamQuery(model, "create", {
          data: {restaurantId: tenant === "venue-a" ? "venue-b" : "venue-a"},
        }, tenant)).toThrow(/override/);
        expect(() => scopeTeamQuery(model, "findMany", {
          where: {OR:[{restaurantId:"other"}]},
        }, tenant)).toThrow(/override/);
        expect(() => scopeTeamQuery(model, "create", {
          data:{lesson:{connect:{id:"other"}}},
        }, tenant)).toThrow(/nested relation/);
      }
    });
  }
  it("preserves attempt history", () => {
    for (const operation of ["update", "updateMany", "upsert", "delete", "deleteMany"]) {
      expect(() => scopeTeamQuery("TeamQuizAttempt", operation, {}, "venue-a"))
        .toThrow(/append-only/);
    }
    expect(scopeTeamQuery("TeamQuizAttempt", "create", {data:{score:80}}, "venue-a"))
      .toEqual({data:{score:80,restaurantId:"venue-a"}});
  });
});
