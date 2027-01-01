import { NextRequest, NextResponse } from "next/server";
import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { nanoid } from "nanoid";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import {
  VOCATION_BUCKET,
  VOCATION_TYPE,
  extractKatedralUploadPaths,
  normalizeWebsiteUrl,
  parseVocationRow,
  slugifyVocation,
  sortVocationItems,
  type VocationBodyMeta,
} from "@/lib/panggilan-utils";

const contactSchema = z.object({
  name: z.string().trim().max(150).optional().default(""),
  role: z.string().trim().max(150).optional().default(""),
  whatsapp: z.string().trim().max(40).optional().default(""),
  phone: z.string().trim().max(40).optional().default(""),
  email: z.string().trim().max(150).optional().default(""),
  address: z.string().trim().max(400).optional().default(""),
  website: z.string().trim().max(400).optional().default(""),
  websiteLabel: z.string().trim().max(100).optional().default(""),
});

const basePayloadSchema = z.object({
  title: z.string().trim().min(2, "Nama ordo/biara wajib diisi (minimal 2 karakter).").max(200),
  category: z.string().trim().max(80).optional().default(""),
  summary: z.string().trim().max(400).optional().default(""),
  displayOrder: z.number().int().min(0).max(9999).optional().default(10),
  imageUrl: z.string().trim().max(600).optional().default(""),
  imageCaption: z.string().trim().max(300).optional().default(""),
  author: z.string().trim().max(120).optional().default(""),
  html: z.string().max(400000).optional().default(""),
  images: z.array(z.string().trim().max(600)).max(10).optional().default([]),
  contact: contactSchema.optional().default({
    name: "",
    role: "",
    whatsapp: "",
    phone: "",
    email: "",
    address: "",
    website: "",
    websiteLabel: "",
  }),
  isPublished: z.boolean().optional().default(true),
});

const updatePayloadSchema = basePayloadSchema.extend({
  id: z.string().trim().min(1, "ID entri tidak valid."),
});

function buildBodyMeta(data: z.infer<typeof basePayloadSchema>): VocationBodyMeta {
  const safeWebsite = normalizeWebsiteUrl(data.contact.website);
  return {
    category: data.category || null,
    summary: data.summary || null,
    displayOrder: data.displayOrder ?? 10,
    html: data.html || "",
    images: data.images.filter(Boolean),
    contact: {
      name: data.contact.name || null,
      role: data.contact.role || null,
      whatsapp: data.contact.whatsapp || null,
      phone: data.contact.phone || null,
      email: data.contact.email || null,
      address: data.contact.address || null,
      website: safeWebsite || null,
      websiteLabel: data.contact.websiteLabel || null,
    },
  };
}

function safeRevalidate(slug?: string | null) {
  try {
    revalidatePath("/panggilan");
    if (slug) revalidatePath(`/panggilan/${slug}`);
    revalidatePath("/admin/panggilan");
    revalidatePath("/", "layout");
  } catch (err) {
    console.error("revalidatePath panggilan warning:", err);
  }
}

async function cleanupRemovedFiles(paths: string[]) {
  if (paths.length === 0) return;
  try {
    const supabase = getSupabaseAdmin();
    const { error } = await supabase.storage.from(VOCATION_BUCKET).remove(paths);
    if (error) {
      console.error("Storage cleanup panggilan warning:", error.message);
    }
  } catch (err) {
    console.error("Storage cleanup panggilan exception:", err);
  }
}

async function requireAdmin() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session || session.user.role !== "ADMIN") {
    return null;
  }
  return session;
}

export async function GET() {
  try {
    const session = await requireAdmin();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from("contents")
      .select("id,type,title,slug,body,imageUrl,imageCaption,author,location,isPublished,createdAt,updatedAt")
      .eq("type", VOCATION_TYPE);

    if (error) throw error;

    const items = sortVocationItems(
      (data ?? [])
        .map((row) => parseVocationRow(row))
        .filter((x): x is NonNullable<typeof x> => x !== null)
    );

    return NextResponse.json({ items });
  } catch (err) {
    console.error("GET /api/admin/panggilan error:", err);
    return NextResponse.json({ error: "Gagal memuat daftar Portal Panggilan." }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await requireAdmin();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const raw = await req.json();
    const parsed = basePayloadSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Data tidak valid." },
        { status: 400 }
      );
    }

    const data = parsed.data;
    if (/data:image\//i.test(data.html)) {
      return NextResponse.json(
        { error: "Terdeteksi gambar base64 di editor. Unggah gambar lewat tombol gambar/seret file." },
        { status: 400 }
      );
    }

    const meta = buildBodyMeta(data);
    const slug = `${slugifyVocation(data.title)}-${nanoid(6)}`;
    const nowIso = new Date().toISOString();

    const supabase = getSupabaseAdmin();
    const { data: created, error } = await supabase
      .from("contents")
      .insert({
        id: nanoid(),
        type: VOCATION_TYPE,
        category: null, // Biarkan null agar enum SQL/Drizzle Berita tetap aman
        title: data.title,
        slug,
        body: JSON.stringify(meta),
        imageUrl: data.imageUrl || null,
        imageCaption: data.imageCaption || null,
        author: data.author || "Tim Panggilan Paroki",
        location: data.contact.address || null,
        eventDate: null,
        eventEndDate: null,
        isPublished: data.isPublished,
        createdBy: session.user.id,
        createdAt: nowIso,
        updatedAt: nowIso,
      })
      .select("id,type,title,slug,body,imageUrl,imageCaption,author,location,isPublished,createdAt,updatedAt")
      .single();

    if (error) throw error;

    safeRevalidate(slug);
    return NextResponse.json({ success: true, item: parseVocationRow(created) });
  } catch (err) {
    console.error("POST /api/admin/panggilan error:", err);
    return NextResponse.json({ error: "Gagal menyimpan data Portal Panggilan." }, { status: 500 });
  }
}

export async function PUT(req: NextRequest) {
  try {
    const session = await requireAdmin();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const raw = await req.json();
    const parsed = updatePayloadSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Data tidak valid." },
        { status: 400 }
      );
    }

    const data = parsed.data;
    if (/data:image\//i.test(data.html)) {
      return NextResponse.json(
        { error: "Terdeteksi gambar base64 di editor. Unggah gambar lewat tombol gambar/seret file." },
        { status: 400 }
      );
    }

    const supabase = getSupabaseAdmin();
    const { data: existing, error: fetchErr } = await supabase
      .from("contents")
      .select("id,type,slug,body,imageUrl")
      .eq("id", data.id)
      .eq("type", VOCATION_TYPE)
      .maybeSingle();

    if (fetchErr) throw fetchErr;
    if (!existing) {
      return NextResponse.json({ error: "Entri Portal Panggilan tidak ditemukan." }, { status: 404 });
    }

    const oldParsed = parseVocationRow(existing);
    const oldPaths = oldParsed
      ? extractKatedralUploadPaths([oldParsed.imageUrl, ...oldParsed.images, oldParsed.html])
      : [];

    const meta = buildBodyMeta(data);
    const { data: updated, error: updateErr } = await supabase
      .from("contents")
      .update({
        title: data.title,
        body: JSON.stringify(meta),
        category: null,
        imageUrl: data.imageUrl || null,
        imageCaption: data.imageCaption || null,
        author: data.author || "Tim Panggilan Paroki",
        location: data.contact.address || null,
        isPublished: data.isPublished,
        updatedAt: new Date().toISOString(),
      })
      .eq("id", data.id)
      .eq("type", VOCATION_TYPE)
      .select("id,type,title,slug,body,imageUrl,imageCaption,author,location,isPublished,createdAt,updatedAt")
      .single();

    if (updateErr) throw updateErr;

    const newPaths = new Set(
      extractKatedralUploadPaths([data.imageUrl, ...(meta.images ?? []), meta.html])
    );
    const removed = oldPaths.filter((p) => !newPaths.has(p));
    await cleanupRemovedFiles(removed);

    safeRevalidate(existing.slug);
    return NextResponse.json({ success: true, item: parseVocationRow(updated) });
  } catch (err) {
    console.error("PUT /api/admin/panggilan error:", err);
    return NextResponse.json({ error: "Gagal memperbarui data Portal Panggilan." }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const session = await requireAdmin();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id")?.trim();
    if (!id) {
      return NextResponse.json({ error: "ID tidak ditemukan." }, { status: 400 });
    }

    const supabase = getSupabaseAdmin();
    const { data: existing, error: fetchErr } = await supabase
      .from("contents")
      .select("id,type,slug,body,imageUrl")
      .eq("id", id)
      .eq("type", VOCATION_TYPE)
      .maybeSingle();

    if (fetchErr) throw fetchErr;
    if (!existing) {
      return NextResponse.json({ error: "Entri tidak ditemukan." }, { status: 404 });
    }

    const parsedOld = parseVocationRow(existing);
    const pathsToDelete = parsedOld
      ? extractKatedralUploadPaths([parsedOld.imageUrl, ...parsedOld.images, parsedOld.html])
      : [];

    const { error: delErr } = await supabase
      .from("contents")
      .delete()
      .eq("id", id)
      .eq("type", VOCATION_TYPE);

    if (delErr) throw delErr;

    await cleanupRemovedFiles(pathsToDelete);
    safeRevalidate(existing.slug);

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("DELETE /api/admin/panggilan error:", err);
    return NextResponse.json({ error: "Gagal menghapus entri Portal Panggilan." }, { status: 500 });
  }
}
