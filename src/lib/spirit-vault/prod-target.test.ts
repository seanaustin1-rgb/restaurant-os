import { describe, it, expect } from "vitest";
import { classifySupabaseTarget } from "./prod-target";

const REF = "abcdefghijklmnopqrst";
const OTHER = "zyxwvutsrqponmlkjihg";

describe("classifySupabaseTarget", () => {
  it("accepts the direct host of the project", () => {
    expect(classifySupabaseTarget(`postgresql://postgres:pw@db.${REF}.supabase.co:5432/postgres`, REF)).toBe("direct");
    expect(classifySupabaseTarget(`postgresql://postgres:pw@db.${REF}.supabase.co/postgres`, REF)).toBe("direct");
  });
  it("accepts the session pooler only when the username names the project", () => {
    expect(
      classifySupabaseTarget(`postgresql://postgres.${REF}:pw@aws-0-us-east-1.pooler.supabase.com:5432/postgres`, REF),
    ).toBe("session-pooler");
    expect(
      classifySupabaseTarget(`postgresql://postgres.${OTHER}:pw@aws-0-us-east-1.pooler.supabase.com:5432/postgres`, REF),
    ).toBe("other-project");
  });
  it("refuses the transaction pooler", () => {
    expect(
      classifySupabaseTarget(`postgresql://postgres.${REF}:pw@aws-0-us-east-1.pooler.supabase.com:6543/postgres`, REF),
    ).toBe("transaction-pooler");
    expect(
      classifySupabaseTarget(
        `postgresql://postgres.${REF}:pw@aws-0-us-east-1.pooler.supabase.com:5432/postgres?pgbouncer=true`,
        REF,
      ),
    ).toBe("transaction-pooler");
  });
  it("never lets a username authorize a direct host of another project", () => {
    expect(classifySupabaseTarget(`postgresql://postgres.${REF}:pw@db.${OTHER}.supabase.co:5432/postgres`, REF)).toBe(
      "other-project",
    );
  });
  it("refuses anything else", () => {
    expect(classifySupabaseTarget(`postgresql://u:p@localhost:5432/db`, REF)).toBe("unrecognized");
    expect(classifySupabaseTarget(`postgresql://postgres.${REF}:pw@evil.example.com:5432/postgres`, REF)).toBe("unrecognized");
    expect(classifySupabaseTarget(undefined, REF)).toBe("unrecognized");
  });
});
