import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { headers } from "next/headers";
import { createClient } from "@supabase/supabase-js";
import { nanoid } from "nanoid";

const BUCKET = "katedral-media";

const ALLOWED_EXTENSIONS: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
};

function getSupabaseAdmin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("Supabase env vars not configured");
  return createClient(url, key, { auth: { persistSession: false } });
}

export async function POST(req: NextRequest) {
  try {
    // Auth check — admin dan couple
    const session = await auth.api.getSession({ headers: await headers() });
    if (
      !session ||
      (session.user.role !== "ADMIN" && session.user.role !== "COUPLE")
    ) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const formData = await req.formData();
    const file = formData.get("file") as File | null;

    if (!file) {
      return NextResponse.json({ error: "Tidak ada file" }, { status: 400 });
    }

    // Validasi tipe & tentukan ekstensi aman dari MIME type
    const uploadExt = ALLOWED_EXTENSIONS[file.type];
    if (!uploadExt) {
      return NextResponse.json(
        { error: "Tipe file tidak didukung. Gunakan JPG, PNG, WebP, atau GIF." },
        { status: 400 }
      );
    }

    // Tetap 10MB sebagai batas aman (mis. untuk GIF atau fallback browser lama)
    if (file.size > 10 * 1024 * 1024) {
      return NextResponse.json(
        { error: "Ukuran file maksimal 10MB." },
        { status: 400 }
      );
    }

    // Kompresi dilakukan di browser sebelum dikirim ke endpoint ini
    const uploadBytes = new Uint8Array(await file.arrayBuffer());
    const supabase = getSupabaseAdmin();

    // Generate unique filename
    const filename = `${nanoid()}.${uploadExt}`;
    const path = `uploads/${filename}`;

    const { error: uploadError } = await supabase.storage
      .from(BUCKET)
      .upload(path, uploadBytes, {
        contentType: file.type,
        cacheControl: "31536000", // cache 1 tahun (aman karena nama file unik)
        upsert: false,
      });

    if (uploadError) {
      console.error("Supabase upload error:", uploadError);
      return NextResponse.json(
        { error: "Gagal mengupload file ke storage." },
        { status: 500 }
      );
    }

    // Get public URL
    const { data: urlData } = supabase.storage.from(BUCKET).getPublicUrl(path);

    return NextResponse.json({ url: urlData.publicUrl });
  } catch (err) {
    console.error("Upload API error:", err);
    const message = err instanceof Error ? err.message : "Server error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}