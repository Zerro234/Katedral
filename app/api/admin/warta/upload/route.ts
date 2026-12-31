import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { headers } from "next/headers";
import { createClient } from "@supabase/supabase-js";
import { nanoid } from "nanoid";
import {
  WARTA_BUCKET,
  WARTA_FOLDER,
  WARTA_MAX_PAGES,
  isSafeWartaFolderPath,
} from "@/lib/warta-utils";

const ALLOWED_IMAGE_TYPES: Record<string, string> = {
  "image/webp": "webp",
  "image/jpeg": "jpg",
};

const FOLDER_ID_RE = /^[A-Za-z0-9_-]{8,40}$/;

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
      folderId?: string;
      pageNumbers?: number[];
      contentType?: string;
    };

    const contentType = (body.contentType ?? "image/webp").trim().toLowerCase();
    const ext = ALLOWED_IMAGE_TYPES[contentType];
    if (!ext) {
      return NextResponse.json(
        { error: "Tipe gambar tidak didukung. Gunakan WebP atau JPEG." },
        { status: 400 }
      );
    }

    const rawNums = Array.isArray(body.pageNumbers) ? body.pageNumbers : [];
    const pageNumbers = Array.from(
      new Set(
        rawNums
          .map((n) => Math.round(Number(n)))
          .filter((n) => Number.isFinite(n) && n >= 1 && n <= WARTA_MAX_PAGES)
      )
    ).sort((a, b) => a - b);

    if (pageNumbers.length === 0 || pageNumbers.length > 15) {
      return NextResponse.json(
        { error: "Batch halaman harus berisi 1 sampai 15 halaman valid." },
        { status: 400 }
      );
    }

    let folderId = (body.folderId ?? "").trim();
    if (folderId) {
      if (!FOLDER_ID_RE.test(folderId)) {
        return NextResponse.json({ error: "ID folder tidak valid." }, { status: 400 });
      }
    } else {
      folderId = nanoid(16);
    }

    const folderPath = `${WARTA_FOLDER}/${folderId}`;
    const supabase = getSupabaseAdmin();

    const uploads = await Promise.all(
      pageNumbers.map(async (pageNum) => {
        const padded = String(pageNum).padStart(3, "0");
        const path = `${folderPath}/page-${padded}.${ext}`;
        const { data, error } = await supabase.storage
          .from(WARTA_BUCKET)
          .createSignedUploadUrl(path);

        if (error || !data?.signedUrl) {
          throw new Error(
            error?.message || `Gagal membuat tautan unggah halaman ${pageNum}.`
          );
        }

        const { data: pubData } = supabase.storage
          .from(WARTA_BUCKET)
          .getPublicUrl(path);

        return {
          pageNum,
          path,
          signedUrl: data.signedUrl,
          publicUrl: pubData.publicUrl,
          contentType,
        };
      })
    );

    return NextResponse.json({
      folderId,
      folderPath,
      uploads,
    });
  } catch (err) {
    console.error("Buletin batch upload URL error:", err);
    const message = err instanceof Error ? err.message : "Server error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const session = await auth.api.getSession({ headers: await headers() });
    if (!session || session.user.role !== "ADMIN") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const folderPath = (req.nextUrl.searchParams.get("folderPath") ?? "").trim();
    if (!isSafeWartaFolderPath(folderPath)) {
      return NextResponse.json({ error: "Folder tidak valid." }, { status: 400 });
    }

    const supabase = getSupabaseAdmin();
    const { data: listed } = await supabase.storage
      .from(WARTA_BUCKET)
      .list(folderPath, { limit: 200 });

    if (listed && listed.length > 0) {
      const paths = listed.map((f) => `${folderPath}/${f.name}`);
      for (let i = 0; i < paths.length; i += 100) {
        await supabase.storage
          .from(WARTA_BUCKET)
          .remove(paths.slice(i, i + 100))
          .catch(() => null);
      }
    }

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("Cleanup temp folder error:", err);
    return NextResponse.json({ error: "Gagal membersihkan folder sementara." }, { status: 500 });
  }
}
