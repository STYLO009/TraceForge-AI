import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { AppShell } from "@/components/app/app-shell";

/**
 * Layout for all authenticated app pages (route group keeps URLs clean).
 * Defense-in-depth: middleware already gates these routes — this re-checks
 * the session server-side and resolves the active workspace name.
 */
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const session = await auth();
  if (!session?.user?.id) redirect("/login");

  const membership = await prisma.membership.findFirst({
    where: { userId: session.user.id },
    include: { workspace: { select: { name: true } } },
    orderBy: { createdAt: "asc" },
  });

  return (
    <AppShell workspaceName={membership?.workspace.name ?? "Workspace"}>
      {children}
    </AppShell>
  );
}
