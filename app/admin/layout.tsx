import { redirect } from "next/navigation";
import { getCachedSession } from "@/lib/session";
import { SidebarAdmin } from "@/components/layout/sidebar-admin";
import { HeaderBar } from "@/components/layout/header-bar";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getCachedSession();

  if (!session || session.user.role !== "ADMIN") {
    redirect("/masuk");
  }

  return (
    <div className="flex h-screen overflow-hidden bg-[#FAF7F2]">
      <SidebarAdmin userName={session.user.name || "Administrator Katedral"} />
      <div className="flex-1 flex flex-col min-w-0">
        <HeaderBar title="Panel Administrasi" />
        <main className="flex-1 overflow-y-auto p-6">{children}</main>
      </div>
    </div>
  );
}
