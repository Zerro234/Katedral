import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { createClient } from "@supabase/supabase-js";
import { nanoid } from "nanoid";
import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { invalidateHomeCache } from "@/lib/home-data";
import { invalidateChurchInfoCache } from "@/lib/church-info";

function getSupabaseAdmin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    throw new Error("Supabase env vars not configured");
  }
  return createClient(url, key, { auth: { persistSession: false } });
}

// Helper to create slug from title
function createSlug(title: string): string {
  return (
    title
      .toLowerCase()
      .replace(/[^a-z0-9\s-]/g, "")
      .trim()
      .replace(/\s+/g, "-") +
    "-" +
    nanoid(6)
  );
}

function extractErrorDetail(err: unknown): { message: string; code?: string } {
  if (!err || typeof err !== "object") {
    return { message: String(err || "Unknown error").slice(0, 300) };
  }
  const e = err as {
    message?: string;
    code?: string;
    details?: string;
    hint?: string;
    cause?: { message?: string; code?: string };
  };
  const baseMsg = e.cause?.message || e.message || "Unknown error";
  const extra = e.details ? ` (${e.details})` : "";
  const message = `${baseMsg}${extra}`.slice(0, 300);
  const code = e.cause?.code || e.code;
  return {
    message,
    ...(code ? { code } : {}),
  };
}

function safeRevalidate() {
  try {
    invalidateHomeCache();
    invalidateChurchInfoCache();
    revalidatePath("/", "layout");
    return { revalidated: true as const };
  } catch (err) {
    const detail = extractErrorDetail(err);
    console.error("revalidatePath warning:", err);
    return { revalidated: false as const, revalidateError: detail.message };
  }
}

// POST: Create new content
export async function POST(req: NextRequest) {
  let step = "auth";
  let payloadKB = 0;
  try {
    const session = await auth.api.getSession({ headers: await headers() });
    if (!session || session.user.role !== "ADMIN") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    step = "parse-body";
    const body = await req.json();
    const {
      title,
      body: contentBody,
      type,
      category,
      eventDate,
      eventEndDate,
      location,
      imageUrl,
      imageCaption,
      author,
    } = body;

    const normalizedBody = typeof contentBody === "string" ? contentBody : "";
    payloadKB = Math.round(normalizedBody.length / 1024);

    if (!title || !type) {
      return NextResponse.json(
        { error: "Judul dan tipe konten wajib diisi." },
        { status: 400 }
      );
    }

    // VALIDASI KETAT: Berita hanya boleh 2 kategori
    if (
      type === "NEWS" &&
      category !== "Berita Paroki" &&
      category !== "Pengumuman"
    ) {
      return NextResponse.json(
        {
          error:
            "Bug Fatal Dicegah: Kategori berita HANYA boleh 'Berita Paroki' atau 'Pengumuman'.",
        },
        { status: 400 }
      );
    }

    step = "db-insert";
    const nowIso = new Date().toISOString();
    const supabase = getSupabaseAdmin();
    const { data: newContent, error: insertError } = await supabase
      .from("contents")
      .insert({
        id: nanoid(),
        title,
        slug: createSlug(title),
        body: normalizedBody,
        type,
        category: category || null,
        eventDate: eventDate || null,
        eventEndDate: eventEndDate || null,
        location: location || null,
        imageUrl: imageUrl || null,
        imageCaption: imageCaption || null,
        author: author || "Sekretariat Paroki",
        createdBy: session.user.id,
        createdAt: nowIso,
        updatedAt: nowIso,
      })
      .select()
      .single();

    if (insertError) throw insertError;

    step = "revalidate";
    const reval = safeRevalidate();

    return NextResponse.json({
      success: true,
      content: newContent,
      ...(reval.revalidated ? {} : { revalidateWarning: reval.revalidateError }),
    });
  } catch (err) {
    const detail = extractErrorDetail(err);
    console.error(`POST /api/admin/konten failed at [${step}]:`, err);
    return NextResponse.json(
      {
        error: `Gagal menyimpan konten [${step}, ${payloadKB}KB]: ${detail.message}${detail.code ? ` (code: ${detail.code})` : ""}`,
        step,
        payloadKB,
        ...(detail.code ? { code: detail.code } : {}),
      },
      { status: 500 }
    );
  }
}

// PUT: Update existing content
export async function PUT(req: NextRequest) {
  let step = "auth";
  let payloadKB = 0;
  try {
    const session = await auth.api.getSession({ headers: await headers() });
    if (!session || session.user.role !== "ADMIN") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    step = "parse-body";
    const body = await req.json();
    const {
      id,
      title,
      body: contentBody,
      type,
      category,
      eventDate,
      eventEndDate,
      location,
      imageUrl,
      imageCaption,
      author,
    } = body;

    const normalizedBody = typeof contentBody === "string" ? contentBody : "";
    payloadKB = Math.round(normalizedBody.length / 1024);

    if (!id) {
      return NextResponse.json(
        { error: "ID konten tidak ditemukan." },
        { status: 400 }
      );
    }

    if (!title || !type) {
      return NextResponse.json(
        { error: "Judul dan tipe konten wajib diisi." },
        { status: 400 }
      );
    }

    // VALIDASI KETAT: Berita hanya boleh 2 kategori
    if (
      type === "NEWS" &&
      category !== "Berita Paroki" &&
      category !== "Pengumuman"
    ) {
      return NextResponse.json(
        {
          error:
            "Bug Fatal Dicegah: Kategori berita HANYA boleh 'Berita Paroki' atau 'Pengumuman'.",
        },
        { status: 400 }
      );
    }

    step = "db-update";
    const supabase = getSupabaseAdmin();
    const { data: updated, error: updateError } = await supabase
      .from("contents")
      .update({
        title,
        body: normalizedBody,
        type,
        category: category || null,
        eventDate: eventDate || null,
        eventEndDate: eventEndDate || null,
        location: location || null,
        imageUrl: imageUrl || null,
        imageCaption: imageCaption || null,
        author: author || "Sekretariat Paroki",
        updatedAt: new Date().toISOString(),
      })
      .eq("id", id)
      .select("id");

    if (updateError) throw updateError;

    if (!updated || updated.length === 0) {
      return NextResponse.json(
        { error: "Konten tidak ditemukan atau sudah dihapus." },
        { status: 404 }
      );
    }

    step = "revalidate";
    const reval = safeRevalidate();

    return NextResponse.json({
      success: true,
      ...(reval.revalidated ? {} : { revalidateWarning: reval.revalidateError }),
    });
  } catch (err) {
    const detail = extractErrorDetail(err);
    console.error(`PUT /api/admin/konten failed at [${step}]:`, err);
    return NextResponse.json(
      {
        error: `Gagal menyimpan perubahan [${step}, ${payloadKB}KB]: ${detail.message}${detail.code ? ` (code: ${detail.code})` : ""}`,
        step,
        payloadKB,
        ...(detail.code ? { code: detail.code } : {}),
      },
      { status: 500 }
    );
  }
}

// DELETE: Remove content
export async function DELETE(req: NextRequest) {
  let step = "auth";
  try {
    const session = await auth.api.getSession({ headers: await headers() });
    if (!session || session.user.role !== "ADMIN") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    step = "parse-query";
    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");

    if (!id) {
      return NextResponse.json(
        { error: "ID tidak ditemukan." },
        { status: 400 }
      );
    }

    step = "db-delete";
    const supabase = getSupabaseAdmin();
    const { error: deleteError } = await supabase
      .from("contents")
      .delete()
      .eq("id", id);

    if (deleteError) throw deleteError;

    step = "revalidate";
    const reval = safeRevalidate();

    return NextResponse.json({
      success: true,
      ...(reval.revalidated ? {} : { revalidateWarning: reval.revalidateError }),
    });
  } catch (err) {
    const detail = extractErrorDetail(err);
    console.error(`DELETE /api/admin/konten failed at [${step}]:`, err);
    return NextResponse.json(
      {
        error: `Gagal menghapus konten [${step}]: ${detail.message}${detail.code ? ` (code: ${detail.code})` : ""}`,
        step,
        ...(detail.code ? { code: detail.code } : {}),
      },
      { status: 500 }
    );
  }
}
