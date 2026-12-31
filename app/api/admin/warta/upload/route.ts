import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { headers } from "next/headers";
import { createClient } from "@supabase/supabase-js";
import { nanoid } from "nanoid";
import {
  WARTA_BUCKET,
  WARTA_FOLDER,
  WARTA_MAX_FILE_BYTES,
} from "@/lib/warta-utils";

function getSupabaseAdmin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    throw new Error("Konfigurasi Supabase belum lengkap.");
  }
  return createClient(url, key, { auth: { persistSession: false } });
}

export async function POST(req: NextRequest) {
  try {
    const session = await auth.api.getSession({ headers: await headers() });
    if (!session || session.user.role !== "ADMIN") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = (await req.json()) as {
      filename?: string;
      contentType?: string;
      size?: number;
    };

    const contentType = (body.contentType ?? "").trim().toLowerCase();
    const filename = (body.filename ?? "").trim().toLowerCase();
    const size = Number(body.size ?? 0);

    if (contentType !== "application/pdf" && !filename.endsWith(".pdf")) {
      return NextResponse.json(
        { error: "Hanya file PDF (.pdf) yang diperbolehkan." },
        { status: 400 }
      );
    }

    if (!Number.isFinite(size) || size <= 0) {
      return NextResponse.json(
        { error: "Ukuran file tidak valid." },
        { status: 400 }
      );
    }

    if (size > WARTA_MAX_FILE_BYTES) {
      return NextResponse.json(
        { error: "Ukuran file PDF maksimal 30 MB." },
        { status: 400 }
      );
    }

    const path = `${WARTA_FOLDER}/${nanoid()}.pdf`;
    const supabase = getSupabaseAdmin();

    const { data, error } = await supabase.storage
      .from(WARTA_BUCKET)
      .createSignedUploadUrl(path);

    if (error || !data?.signedUrl) {
      console.error("Signed upload URL error:", error);
      return NextResponse.json(
        {
          error:
            error?.message ||
            "Gagal membuat tautan unggah ke Supabase Storage.",
        },
        { status: 500 }
      );
    }

    const { data: pubData } = supabase.storage
      .from(WARTA_BUCKET)
      .getPublicUrl(path);

    return NextResponse.json({
      signedUrl: data.signedUrl,
      token: data.token,
      path,
      publicUrl: pubData.publicUrl,
    });
  } catch (err) {
    console.error("Warta upload URL API error:", err);
    const message = err instanceof Error ? err.message : "Server error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
