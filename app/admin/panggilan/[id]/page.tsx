import { notFound } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { contents } from "@/lib/db/schema";
import { VOCATION_TYPE, parseVocationRow } from "@/lib/panggilan-utils";
import { VocationFormClient } from "@/components/admin/VocationFormClient";

export const dynamic = "force-dynamic";

export default async function EditPortalPanggilanPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const rows = await db
    .select({
      id: contents.id,
      type: contents.type,
      title: contents.title,
      slug: contents.slug,
      body: contents.body,
      imageUrl: contents.imageUrl,
      imageCaption: contents.imageCaption,
      author: contents.author,
      location: contents.location,
      isPublished: contents.isPublished,
      createdAt: contents.createdAt,
      updatedAt: contents.updatedAt,
    })
    .from(contents)
    .where(and(eq(contents.id, id), eq(contents.type, VOCATION_TYPE)))
    .limit(1);

  if (rows.length === 0) notFound();
  const item = parseVocationRow(rows[0]);
  if (!item) notFound();

  return <VocationFormClient mode="edit" initialData={item} />;
}
