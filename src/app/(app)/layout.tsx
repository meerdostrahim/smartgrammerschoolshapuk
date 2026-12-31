import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import AppShell from "@/components/AppShell";
import { ToastProvider } from "@/components/ui";
import { getCurrentUser } from "@/lib/auth";
import { getSchoolSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: ReactNode }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const school = await getSchoolSettings();

  return (
    <ToastProvider>
      <AppShell
        user={{
          id: user.id,
          fullName: user.fullName,
          email: user.email,
          roleCode: user.roleCode,
          roleName: user.roleName,
          permissions: user.permissions,
        }}
        school={{ name: school.name, shortName: school.shortName, logoUrl: school.logoUrl }}
      >
        {children}
      </AppShell>
    </ToastProvider>
  );
}
