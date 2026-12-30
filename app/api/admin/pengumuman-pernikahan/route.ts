import { NextRequest, NextResponse } from "next/server";
import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { nanoid } from "nanoid";
import { auth } from "@/lib/auth";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { invalidateHomeCache } from "@/lib/home-data";
import {
  DEFAULT_WEDDING_LOCATION,
  isValidDateKey,
  normalizeRegNum,
  parseManualWeddingRow,
  type ManualWeddingBody,
} from "@/lib/wedding-utils";

const CONTENT_TYPE = "WEDDING_ANNOUNCEMENT";

function syncCaches() {
  try {
    invalidateHomeCache();
    revalidatePath("/");
    revalidatePath("/admin/pernikahan");
  } catch (err) {
    console.error("syncCaches warning:", err);
  }
}

function cleanText(raw: unknown, maxLen: number): string {
  if (typeof raw !== "string") return "";
  return raw.trim().replace(/\s+/g, " ").slice(0, maxLen);
}

function validateAndNormalizePayload(input: Record<string, unknown>) {
  const groomName = cleanText(input.groomName, 120);
  const brideName = cleanText(input.brideName, 120);
  const groomParish = cleanText(input.groomParish, 140);
  const brideParish = cleanText(input.brideParish, 140);
  const weddingDate = cleanText(input.weddingDate, 20);
  const rawTime = cleanText(input.preferredWeddingTime, 10);
  const location =
    cleanText(input.location, 160) || DEFAULT_WEDDING_LOCATION;
  const linkedReg = normalizeRegNum(
    cleanText(input.linkedRegistrationNumber, 60)
  );
  const isPublished = input.isPublished !== false;

  if (!groomName || !brideName) {
    return {
      error: "Nama mempelai pria dan wanita wajib diisi.",
    } as const;
  }

  if (!weddingDate || !isValidDateKey(weddingDate)) {
    return {
      error: "Tanggal pemberkatan tidak valid (gunakan format YYYY-MM-DD).",
    } as const;
  }

  let preferredWeddingTime: string | null = null;
  if (rawTime) {
    if (!/^\d{2}:\d{2}$/.test(rawTime)) {
      return {
        error: "Jam pemberkatan tidak valid (gunakan format HH:mm).",
      } as const;
    }
    const [hh, mm] = rawTime.split(":").map(Number);
    if (hh < 0 || hh > 23 || mm < 0 || mm > 59) {
      return { error: "Rentang jam pemberkatan tidak valid." } as const;
    }
    preferredWeddingTime = rawTime;
  }

  const bodyData: ManualWeddingBody = {
    groomName,
    brideName,
    groomParish: groomParish || null,
    brideParish: brideParish || null,
    preferredWeddingTime,
    linkedRegistrationNumber: linkedReg || null,
    isPublished,
  };

  return {
    data: {
      title: `${groomName} & ${brideName}`,
      eventDate: weddingDate,
      location,
      body: JSON.stringify(bodyData),
    },
  } as const;
}

export async function POST(req: NextRequest) {
  try {
    const session = await auth.api.getSession({ headers: await headers() });
    if (!session || session.user.role !== "ADMIN") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const raw = (await req.json()) as Record<string, unknown>;
    const validated = validateAndNormalizePayload(raw);
    if ("error" in validated) {
      return NextResponse.json({ error: validated.error }, { status: 400 });
    }

    const nowIso = new Date().toISOString();
    const supabase = getSupabaseAdmin();
    const { data: inserted, error } = await supabase
      .from("contents")
      .insert({
        id: nanoid(),
        title: validated.data.title,
        slug: `pengumuman-nikah-${nanoid(10)}`,
        body: validated.data.body,
        type: CONTENT_TYPE,
        category: null,
        eventDate: validated.data.eventDate,
        eventEndDate: null,
        location: validated.data.location,
        imageUrl: null,
        imageCaption: null,
        author: session.user.name || "Sekretariat Paroki",
        createdBy: session.user.id,
        createdAt: nowIso,
        updatedAt: nowIso,
      })
      .select("id, title, eventDate, location, body, createdAt, updatedAt")
      .single();

    if (error) throw error;

    syncCaches();

    const item = parseManualWeddingRow(inserted);
    return NextResponse.json({ success: true, item });
  } catch (err) {
    console.error("POST /api/admin/pengumuman-pernikahan error:", err);
    return NextResponse.json(
      { error: "Gagal menambahkan pengumuman perkawinan." },
      { status: 500 }
    );
  }
}

export async function PUT(req: NextRequest) {
  try {
    const session = await auth.api.getSession({ headers: await headers() });
    if (!session || session.user.role !== "ADMIN") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const raw = (await req.json()) as Record<string, unknown>;
    const id = cleanText(raw.id, 100);
    if (!id) {
      return NextResponse.json(
        { error: "ID pengumuman tidak ditemukan." },
        { status: 400 }
      );
    }

    const supabase = getSupabaseAdmin();
    const { data: existing, error: fetchError } = await supabase
      .from("contents")
      .select("id, title, eventDate, location, body, createdAt, updatedAt")
      .eq("id", id)
      .eq("type", CONTENT_TYPE)
      .maybeSingle();

    if (fetchError) throw fetchError;
    if (!existing) {
      return NextResponse.json(
        { error: "Pengumuman manual tidak ditemukan." },
        { status: 404 }
      );
    }

    const nowIso = new Date().toISOString();

    if (raw.action === "TOGGLE_PUBLISHED") {
      const current = parseManualWeddingRow(existing);
      if (!current) {
        return NextResponse.json(
          { error: "Data pengumuman tidak valid untuk diperbarui." },
          { status: 400 }
        );
      }

      const nextPublished =
        typeof raw.isPublished === "boolean"
          ? raw.isPublished
          : !current.isPublished;

      const bodyData: ManualWeddingBody = {
        groomName: current.groomName,
        brideName: current.brideName,
        groomParish: current.groomParish,
        brideParish: current.brideParish,
        preferredWeddingTime: current.preferredWeddingTime,
        linkedRegistrationNumber: current.linkedRegistrationNumber,
        isPublished: nextPublished,
      };

      const { data: updated, error: updateError } = await supabase
        .from("contents")
        .update({
          body: JSON.stringify(bodyData),
          updatedAt: nowIso,
        })
        .eq("id", id)
        .eq("type", CONTENT_TYPE)
        .select("id, title, eventDate, location, body, createdAt, updatedAt")
        .single();

      if (updateError) throw updateError;
      syncCaches();
      return NextResponse.json({
        success: true,
        item: parseManualWeddingRow(updated),
      });
    }

    const validated = validateAndNormalizePayload(raw);
    if ("error" in validated) {
      return NextResponse.json({ error: validated.error }, { status: 400 });
    }

    const { data: updated, error: updateError } = await supabase
      .from("contents")
      .update({
        title: validated.data.title,
        eventDate: validated.data.eventDate,
        location: validated.data.location,
        body: validated.data.body,
        category: null,
        updatedAt: nowIso,
      })
      .eq("id", id)
      .eq("type", CONTENT_TYPE)
      .select("id, title, eventDate, location, body, createdAt, updatedAt")
      .single();

    if (updateError) throw updateError;

    syncCaches();
    return NextResponse.json({
      success: true,
      item: parseManualWeddingRow(updated),
    });
  } catch (err) {
    console.error("PUT /api/admin/pengumuman-pernikahan error:", err);
    return NextResponse.json(
      { error: "Gagal memperbarui pengumuman perkawinan." },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const session = await auth.api.getSession({ headers: await headers() });
    if (!session || session.user.role !== "ADMIN") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const id = cleanText(searchParams.get("id"), 100);
    if (!id) {
      return NextResponse.json(
        { error: "ID pengumuman tidak ditemukan." },
        { status: 400 }
      );
    }

    const supabase = getSupabaseAdmin();
    const { data: deleted, error } = await supabase
      .from("contents")
      .delete()
      .eq("id", id)
      .eq("type", CONTENT_TYPE)
      .select("id");

    if (error) throw error;
    if (!deleted || deleted.length === 0) {
      return NextResponse.json(
        { error: "Pengumuman manual tidak ditemukan." },
        { status: 404 }
      );
    }

    syncCaches();
    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("DELETE /api/admin/pengumuman-pernikahan error:", err);
    return NextResponse.json(
      { error: "Gagal menghapus pengumuman perkawinan." },
      { status: 500 }
    );
  }
}
