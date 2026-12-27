import { redirect } from "next/navigation";
import { getCachedSession } from "@/lib/session";
import { SidebarUser } from "@/components/layout/sidebar-user";
import { HeaderBar } from "@/components/layout/header-bar";

export default async function DasborLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getCachedSession();

  if (!session) {
    redirect("/masuk");
  }

  if (session.user.role === "ADMIN") {
    redirect("/admin/ringkasan");
  }

  if (session.user.role !== "COUPLE") {
    redirect("/masuk");
  }

  return (
    <div className="flex h-screen overflow-hidden bg-[#FAF7F2]">
      <SidebarUser />
      <div className="flex-1 flex flex-col min-w-0">
        <HeaderBar title="Portal Pengantin" />
        <main className="flex-1 overflow-y-auto p-6">{children}</main>
      </div>
    </div>
  );
}
