import { getCurrentUser } from "@/lib/auth";
import { handle } from "@/lib/http";
import { getSchoolSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";

export async function GET() {
  return handle(async () => {
    const user = await getCurrentUser();
    const school = await getSchoolSettings();
    return {
      user,
      school: { name: school.name, shortName: school.shortName, logoUrl: school.logoUrl, address: school.address },
    };
  });
}
