import { createClient } from "@supabase/supabase-js";
import { WartaAdminClient } from "./WartaAdminClient";
import {
  WARTA_TYPE,
  parseWartaRow,
  sortWartaDesc,
  type RawContentRow,
  type WartaItem,
} from "@/lib/warta-utils";

export const dynamic = "force-dynamic";

export default async function AdminWartaPage() {
  let items: WartaItem[] = [];
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (url && key) {
    const supabase = createClient(url, key, { auth: { persistSession: false } });
    const { data, error } = await supabase
      .from("contents")
      .select("id, type, title, slug, body, imageUrl, eventDate, isPublished, createdAt, updatedAt")
      .eq("type", WARTA_TYPE)
      .order("eventDate", { ascending: false });

    if (!error && data) {
      items = sortWartaDesc(
        (data as RawContentRow[])
          .map(parseWartaRow)
          .filter((x): x is WartaItem => x !== null)
      );
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1
          className="text-3xl font-bold text-[#2C1F14]"
          style={{ fontFamily: "var(--font-cormorant)" }}
        >
          Kelola Buletin Katedral
        </h1>
        <p className="text-sm text-[#6B5744] mt-1">
          Unggah PDF buletin untuk otomatis dikonversi menjadi halaman WebP ringan berwatermark tipis di menu Warta (/warta), tanpa tombol unduh PDF.
        </p>
      </div>
      <WartaAdminClient initialItems={items} />
    </div>
  );
}
