import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { auth } from "@/lib/auth";
import { headers } from "next/headers";
import { createClient } from "@supabase/supabase-js";
import { nanoid } from "nanoid";
import {
  WARTA_BUCKET,
  WARTA_TYPE,
  extractDateKey,
  isSafeHttpUrl,
  isSafeWartaStoragePath,
  parseWartaRow,
  slugifyWarta,
  sortWartaDesc,
  type RawContentRow,
  type WartaMetadata,
} from "@/lib/warta-utils";

function getSupabaseAdmin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    throw new Error("Konfigurasi Supabase belum lengkap.");
  }
  return createClient(url, key, { auth: { persistSession: false } });
}

function safeRevalidate(slugs: Array<string | null | undefined>) {
  try {
    revalidatePath("/warta");
    for (const slug of slugs) {
      if (slug) revalidatePath(`/warta/${slug}`);
    }
  } catch {
    // Aman diabaikan bila runtime memakai dynamic rendering / tanpa incremental cache
  }
}

async function ensureUniqueSlug(
  supabase: ReturnType<typeof getSupabaseAdmin>,
  title: string,
  excludeId?: string
): Promise<string> {
  const base = slugifyWarta(title);
  const { data } = await supabase
    .from("contents")
    .select("id, slug")
    .eq("slug", base)
    .maybeSingle();

  if (!data || (excludeId && data.id === excludeId)) {
    return base;
  }
  return `${base}-${nanoid(4).toLowerCase()}`;
}

export async function GET() {
  try {
    const session = await auth.api.getSession({ headers: await headers() });
    if (!session || session.user.role !== "ADMIN") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from("contents")
      .select("id, type, title, slug, body, imageUrl, eventDate, isPublished, createdAt, updatedAt")
      .eq("type", WARTA_TYPE)
      .order("eventDate", { ascending: false });

    if (error) {
      console.error("GET buletin error:", error);
      return NextResponse.json({ error: "Gagal mengambil data buletin." }, { status: 500 });
    }

    const items = sortWartaDesc(
      ((data ?? []) as RawContentRow[])
        .map(parseWartaRow)
        .filter((x): x is NonNullable<typeof x> => x !== null)
    );

    return NextResponse.json({ items });
  } catch (err) {
    console.error("GET /api/admin/warta error:", err);
    return NextResponse.json({ error: "Terjadi kesalahan server." }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await auth.api.getSession({ headers: await headers() });
    if (!session || session.user.role !== "ADMIN") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = (await req.json()) as {
      title?: string;
      editionNumber?: string | null;
      publishedDate?: string;
      pdfUrl?: string;
      pdfPath?: string | null;
      fileSize?: number | null;
      pageCount?: number | null;
      summary?: string | null;
      isPublished?: boolean;
    };

    const title = (body.title ?? "").trim().slice(0, 180);
    const publishedDate = extractDateKey(body.publishedDate);
    const pdfUrl = (body.pdfUrl ?? "").trim();

    if (!title) {
      return NextResponse.json({ error: "Judul buletin wajib diisi." }, { status: 400 });
    }
    if (!publishedDate) {
      return NextResponse.json({ error: "Tanggal terbit wajib diisi." }, { status: 400 });
    }
    if (!pdfUrl || !isSafeHttpUrl(pdfUrl)) {
      return NextResponse.json({ error: "File PDF buletin wajib diunggah." }, { status: 400 });
    }

    const pdfPath =
      typeof body.pdfPath === "string" && isSafeWartaStoragePath(body.pdfPath.trim())
        ? body.pdfPath.trim()
        : null;

    const meta: WartaMetadata = {
      editionNumber: body.editionNumber?.trim().slice(0, 20) || null,
      pdfUrl,
      pdfPath,
      fileSize:
        typeof body.fileSize === "number" && Number.isFinite(body.fileSize) && body.fileSize > 0
          ? Math.round(body.fileSize)
          : null,
      pageCount:
        typeof body.pageCount === "number" && Number.isFinite(body.pageCount) && body.pageCount > 0
          ? Math.round(body.pageCount)
          : null,
      summary: body.summary?.trim().slice(0, 400) || null,
    };

    const supabase = getSupabaseAdmin();
    const id = nanoid();
    const slug = await ensureUniqueSlug(supabase, title);
    const nowIso = new Date().toISOString();

    const { data, error } = await supabase
      .from("contents")
      .insert({
        id,
        type: WARTA_TYPE,
        category: null,
        title,
        slug,
        body: JSON.stringify(meta),
        imageUrl: null,
        eventDate: publishedDate,
        isPublished: body.isPublished !== false,
        createdBy: session.user.id,
        createdAt: nowIso,
        updatedAt: nowIso,
      })
      .select("id, type, title, slug, body, imageUrl, eventDate, isPublished, createdAt, updatedAt")
      .single();

    if (error || !data) {
      console.error("POST buletin error:", error);
      return NextResponse.json({ error: "Gagal menyimpan buletin baru." }, { status: 500 });
    }

    safeRevalidate([slug]);

    return NextResponse.json({
      success: true,
      item: parseWartaRow(data as RawContentRow),
    });
  } catch (err) {
    console.error("POST /api/admin/warta error:", err);
    return NextResponse.json({ error: "Terjadi kesalahan server." }, { status: 500 });
  }
}

export async function PUT(req: NextRequest) {
  try {
    const session = await auth.api.getSession({ headers: await headers() });
    if (!session || session.user.role !== "ADMIN") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = (await req.json()) as {
      id?: string;
      action?: string;
      title?: string;
      editionNumber?: string | null;
      publishedDate?: string;
      pdfUrl?: string;
      pdfPath?: string | null;
      fileSize?: number | null;
      pageCount?: number | null;
      summary?: string | null;
      isPublished?: boolean;
    };

    const id = (body.id ?? "").trim();
    if (!id) {
      return NextResponse.json({ error: "ID buletin wajib diisi." }, { status: 400 });
    }

    const supabase = getSupabaseAdmin();
    const { data: existingRow, error: fetchError } = await supabase
      .from("contents")
      .select("id, type, title, slug, body, imageUrl, eventDate, isPublished, createdAt, updatedAt")
      .eq("id", id)
      .eq("type", WARTA_TYPE)
      .maybeSingle();

    if (fetchError || !existingRow) {
      return NextResponse.json({ error: "Data buletin tidak ditemukan." }, { status: 404 });
    }

    const existing = parseWartaRow(existingRow as RawContentRow);
    const nowIso = new Date().toISOString();

    if (body.action === "TOGGLE_PUBLISHED") {
      const { data: updated, error: updErr } = await supabase
        .from("contents")
        .update({
          isPublished: Boolean(body.isPublished),
          updatedAt: nowIso,
        })
        .eq("id", id)
        .eq("type", WARTA_TYPE)
        .select("id, type, title, slug, body, imageUrl, eventDate, isPublished, createdAt, updatedAt")
        .single();

      if (updErr || !updated) {
        return NextResponse.json({ error: "Gagal mengubah status tayang." }, { status: 500 });
      }
      safeRevalidate([existing?.slug]);
      return NextResponse.json({
        success: true,
        item: parseWartaRow(updated as RawContentRow),
      });
    }

    const title = (body.title ?? "").trim().slice(0, 180);
    const publishedDate = extractDateKey(body.publishedDate);
    const pdfUrl = (body.pdfUrl ?? "").trim();

    if (!title) {
      return NextResponse.json({ error: "Judul buletin wajib diisi." }, { status: 400 });
    }
    if (!publishedDate) {
      return NextResponse.json({ error: "Tanggal terbit wajib diisi." }, { status: 400 });
    }
    if (!pdfUrl || !isSafeHttpUrl(pdfUrl)) {
      return NextResponse.json({ error: "File PDF buletin wajib valid." }, { status: 400 });
    }

    const newPdfPath =
      typeof body.pdfPath === "string" && isSafeWartaStoragePath(body.pdfPath.trim())
        ? body.pdfPath.trim()
        : null;

    const meta: WartaMetadata = {
      editionNumber: body.editionNumber?.trim().slice(0, 20) || null,
      pdfUrl,
      pdfPath: newPdfPath,
      fileSize:
        typeof body.fileSize === "number" && Number.isFinite(body.fileSize) && body.fileSize > 0
          ? Math.round(body.fileSize)
          : null,
      pageCount:
        typeof body.pageCount === "number" && Number.isFinite(body.pageCount) && body.pageCount > 0
          ? Math.round(body.pageCount)
          : null,
      summary: body.summary?.trim().slice(0, 400) || null,
    };

    const { data: updated, error: updErr } = await supabase
      .from("contents")
      .update({
        title,
        body: JSON.stringify(meta),
        eventDate: publishedDate,
        isPublished: body.isPublished !== false,
        updatedAt: nowIso,
      })
      .eq("id", id)
      .eq("type", WARTA_TYPE)
      .select("id, type, title, slug, body, imageUrl, eventDate, isPublished, createdAt, updatedAt")
      .single();

    if (updErr || !updated) {
      console.error("PUT buletin error:", updErr);
      return NextResponse.json({ error: "Gagal memperbarui buletin." }, { status: 500 });
    }

    // Hapus PDF lama jika admin mengganti file
    if (
      existing?.pdfPath &&
      existing.pdfPath !== newPdfPath &&
      isSafeWartaStoragePath(existing.pdfPath)
    ) {
      await supabase.storage.from(WARTA_BUCKET).remove([existing.pdfPath]).catch(() => null);
    }

    const parsedUpdated = parseWartaRow(updated as RawContentRow);
    safeRevalidate([existing?.slug, parsedUpdated?.slug]);

    return NextResponse.json({
      success: true,
      item: parsedUpdated,
    });
  } catch (err) {
    console.error("PUT /api/admin/warta error:", err);
    return NextResponse.json({ error: "Terjadi kesalahan server." }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const session = await auth.api.getSession({ headers: await headers() });
    if (!session || session.user.role !== "ADMIN") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const id = (req.nextUrl.searchParams.get("id") ?? "").trim();
    if (!id) {
      return NextResponse.json({ error: "ID buletin wajib disertakan." }, { status: 400 });
    }

    const supabase = getSupabaseAdmin();
    const { data: existingRow } = await supabase
      .from("contents")
      .select("id, body, imageUrl, title, slug, eventDate, isPublished")
      .eq("id", id)
      .eq("type", WARTA_TYPE)
      .maybeSingle();

    if (!existingRow) {
      return NextResponse.json({ error: "Data buletin tidak ditemukan." }, { status: 404 });
    }

    const existing = parseWartaRow(existingRow as RawContentRow);

    const { error: delErr } = await supabase
      .from("contents")
      .delete()
      .eq("id", id)
      .eq("type", WARTA_TYPE);

    if (delErr) {
      console.error("DELETE buletin error:", delErr);
      return NextResponse.json({ error: "Gagal menghapus buletin." }, { status: 500 });
    }

    if (existing?.pdfPath && isSafeWartaStoragePath(existing.pdfPath)) {
      await supabase.storage.from(WARTA_BUCKET).remove([existing.pdfPath]).catch(() => null);
    }

    safeRevalidate([existing?.slug]);

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("DELETE /api/admin/warta error:", err);
    return NextResponse.json({ error: "Terjadi kesalahan server." }, { status: 500 });
  }
}
