import type { UserRole } from "@prisma/client";

export function landingPathForRole(role: UserRole): string {
  if (role === "BARTENDER") return "/admin/spirit-vault/queue";
  if (role === "INVESTOR") return "/investor";
  return "/onboarding";
}
