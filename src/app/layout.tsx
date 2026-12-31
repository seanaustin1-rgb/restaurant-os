import type { Metadata } from "next";
import { ClerkProvider } from "@clerk/nextjs";
import { auth } from "@clerk/nextjs/server";
import { dark } from "@clerk/themes";
import type { BusinessType, UserRole } from "@prisma/client";
import { isBartenderOnly } from "@/lib/access/roles";
import { AppHeader } from "@/components/AppHeader";
import { prisma } from "@/lib/prisma";
import { listMyTeamTenants } from "@/lib/team/tenants";
import { fontVariables } from "./fonts";
import "./globals.css";

export const metadata: Metadata = {
  title: "OutFront Data",
  description: "Financial insights for operators — know your numbers, decide now.",
};

async function loadSignedInAccess(): Promise<{ roles: UserRole[]; businessTypes: BusinessType[]; teamOnly: boolean; hasTeamAccess: boolean; teamManager: boolean }> {
  const { userId } = await auth();
  if (!userId) return { roles: [], businessTypes: [], teamOnly: false, hasTeamAccess: false, teamManager: false };

  const rows = await prisma.userRestaurantRole.findMany({
    where: { clerkUserId: userId },
    select: { role: true, restaurant: { select: { businessType: true } } },
  });
  const roles = [...new Set(rows.map((row) => row.role))];
  const teams = await listMyTeamTenants();
  return {
    roles,
    businessTypes: [...new Set(rows.map((row) => row.restaurant.businessType))],
    teamOnly: roles.length === 0 && teams.length > 0,
    hasTeamAccess: teams.length > 0,
    teamManager: teams.some((team) => team.viewer.role === "MANAGER"),
  };
}

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { roles, businessTypes, teamOnly, hasTeamAccess, teamManager } = await loadSignedInAccess();

  return (
    <ClerkProvider
      appearance={{
        // Start from Clerk's dark base theme so popover/menu secondary text,
        // borders and inputs are legible on the dark UI (the prior config only
        // set colorText, leaving menu items like "Manage account" / "Sign out"
        // dark-on-dark), then layer the brand palette on top.
        baseTheme: dark,
        variables: {
          colorPrimary: "#C8873A",
          colorBackground: "#141614",
          colorText: "#E6E8E4",
        },
      }}
    >
      <html lang="en" className={fontVariables}>
        <body className="min-h-screen bg-ink text-ink-text antialiased">
          {!isBartenderOnly(roles) && <AppHeader roles={roles} businessTypes={businessTypes} teamOnly={teamOnly} hasTeamAccess={hasTeamAccess} teamManager={teamManager} />}
          {children}
        </body>
      </html>
    </ClerkProvider>
  );
}
