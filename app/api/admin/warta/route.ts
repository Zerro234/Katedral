import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { auth } from "@/lib/auth";
import { headers } from "next/headers";
import { createClient } from "@supabase/supabase-js";
import { nanoid } from "nanoid";
import {
  WARTA_BUCKET,
  WARTA_MAX_PAGES,
  WARTA_TYPE,
  extractDateKey,
  isSafeHttpUrl,
  isSafeWartaFolderPath,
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
    // Aman diabaikan bila runtime memakai dynamic rendering
  }
}

async function removeStoragePaths(
  supabase: ReturnType<typeof getSupabaseAdmin>,
  paths: string[]
) {
  const unique = Array.from(new Set(paths.filter(isSafeWartaStoragePath)));
  for (let i = 0; i < unique.length; i += 100) {
    await supabase.storage
      .from(WARTA_BUCKET)
      .remove(unique.slice(i, i + 100))
      .catch(() => null);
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

function sanitizePagesInput(rawPages: unknown, rawPaths: unknown) {
  const pages = Array.isArray(rawPages)
    ? rawPages
        .filter((u): u is string => typeof u === "string" && isSafeHttpUrl(u.trim()))
        .map((u) => u.trim())
        .slice(0, WARTA_MAX_PAGES)
    : [];

  const pagePaths = Array.isArray(rawPaths)
    ? rawPaths
        .filter((p): p is string => typeof p === "string" && isSafeWartaStoragePath(p.trim()))
        .map((p) => p.trim())
        .slice(0, WARTA_MAX_PAGES)
    : [];

  return { pages, pagePaths };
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
      pages?: unknown;
      pagePaths?: unknown;
      folderPath?: string | null;
      aspectRatio?: number | null;
      originalPdfSize?: number | null;
      watermarkApplied?: boolean;
      fileSize?: number | null;
      summary?: string | null;
      isPublished?: boolean;
    };

    const title = (body.title ?? "").trim().slice(0, 180);
    const publishedDate = extractDateKey(body.publishedDate);
    const { pages, pagePaths } = sanitizePagesInput(body.pages, body.pagePaths);

    if (!title) {
      return NextResponse.json({ error: "Judul buletin wajib diisi." }, { status: 400 });
    }
    if (!publishedDate) {
      return NextResponse.json({ error: "Tanggal terbit wajib diisi." }, { status: 400 });
    }
    if (pages.length === 0) {
      return NextResponse.json(
        { error: "Silakan unggah dan konversi file PDF buletin terlebih dahulu." },
        { status: 400 }
      );
    }

    const aspectRatio =
      typeof body.aspectRatio === "number" &&
      Number.isFinite(body.aspectRatio) &&
      body.aspectRatio >= 0.3 &&
      body.aspectRatio <= 2.5
        ? Number(body.aspectRatio.toFixed(4))
        : 0.707;

    const meta: WartaMetadata = {
      editionNumber: body.editionNumber?.trim().slice(0, 20) || null,
      pages,
      pagePaths,
      folderPath:
        typeof body.folderPath === "string" && isSafeWartaFolderPath(body.folderPath.trim())
          ? body.folderPath.trim()
          : null,
      aspectRatio,
      originalPdfSize:
        typeof body.originalPdfSize === "number" &&
        Number.isFinite(body.originalPdfSize) &&
        body.originalPdfSize > 0
          ? Math.round(body.originalPdfSize)
          : null,
      watermarkApplied: Boolean(body.watermarkApplied),
      fileSize:
        typeof body.fileSize === "number" && Number.isFinite(body.fileSize) && body.fileSize > 0
          ? Math.round(body.fileSize)
          : null,
      pageCount: pages.length,
      summary: body.summary?.trim().slice(0, 400) || null,
      pdfUrl: null,
      pdfPath: null,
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
      pages?: unknown;
      pagePaths?: unknown;
      folderPath?: string | null;
      aspectRatio?: number | null;
      originalPdfSize?: number | null;
      watermarkApplied?: boolean;
      fileSize?: number | null;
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
    const { pages, pagePaths } = sanitizePagesInput(body.pages, body.pagePaths);

    if (!title) {
      return NextResponse.json({ error: "Judul buletin wajib diisi." }, { status: 400 });
    }
    if (!publishedDate) {
      return NextResponse.json({ error: "Tanggal terbit wajib diisi." }, { status: 400 });
    }

    const keepingLegacy = pages.length === 0 && Boolean(existing?.isLegacyPdf);
    if (pages.length === 0 && !keepingLegacy) {
      return NextResponse.json(
        { error: "File halaman WebP buletin wajib tersedia." },
        { status: 400 }
      );
    }

    const aspectRatio =
      typeof body.aspectRatio === "number" &&
      Number.isFinite(body.aspectRatio) &&
      body.aspectRatio >= 0.3 &&
      body.aspectRatio <= 2.5
        ? Number(body.aspectRatio.toFixed(4))
        : existing?.aspectRatio ?? 0.707;

    const meta: WartaMetadata = keepingLegacy
      ? {
          editionNumber: body.editionNumber?.trim().slice(0, 20) || null,
          pdfUrl: existing?.pdfUrl ?? null,
          pdfPath: existing?.pdfPath ?? null,
          fileSize: existing?.fileSize ?? null,
          pageCount: existing?.pageCount ?? null,
          summary: body.summary?.trim().slice(0, 400) || null,
        }
      : {
          editionNumber: body.editionNumber?.trim().slice(0, 20) || null,
          pages,
          pagePaths,
          folderPath:
            typeof body.folderPath === "string" && isSafeWartaFolderPath(body.folderPath.trim())
              ? body.folderPath.trim()
              : null,
          aspectRatio,
          originalPdfSize:
            typeof body.originalPdfSize === "number" &&
            Number.isFinite(body.originalPdfSize) &&
            body.originalPdfSize > 0
              ? Math.round(body.originalPdfSize)
              : null,
          watermarkApplied: Boolean(body.watermarkApplied),
          fileSize:
            typeof body.fileSize === "number" && Number.isFinite(body.fileSize) && body.fileSize > 0
              ? Math.round(body.fileSize)
              : null,
          pageCount: pages.length,
          summary: body.summary?.trim().slice(0, 400) || null,
          pdfUrl: null,
          pdfPath: null,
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

    // Hapus file storage lama jika admin mengganti halaman atau migrasi dari PDF lama
    if (!keepingLegacy && existing) {
      const keepSet = new Set(pagePaths);
      const oldPaths = [
        ...existing.pagePaths,
        ...(existing.pdfPath ? [existing.pdfPath] : []),
      ];
      const toRemove = oldPaths.filter((p) => !keepSet.has(p));
      if (toRemove.length > 0) {
        await removeStoragePaths(supabase, toRemove);
      }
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

    if (existing) {
      const toRemove = [
        ...existing.pagePaths,
        ...(existing.pdfPath ? [existing.pdfPath] : []),
      ];
      if (toRemove.length > 0) {
        await removeStoragePaths(supabase, toRemove);
      }
    }

    safeRevalidate([existing?.slug]);

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("DELETE /api/admin/warta error:", err);
    return NextResponse.json({ error: "Terjadi kesalahan server." }, { status: 500 });
  }
}
