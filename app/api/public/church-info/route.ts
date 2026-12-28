import { NextResponse } from "next/server";
import { getChurchSettings } from "@/lib/church-info";

export const revalidate = 3600; // ISR: revalidate every 1 hour

export async function GET() {
  try {
    const settings = await getChurchSettings();

    if (!settings) {
      return NextResponse.json(
        { settings: null },
        {
          headers: {
            "Cache-Control":
              "public, s-maxage=300, stale-while-revalidate=3600",
          },
        }
      );
    }

    return NextResponse.json(
      { settings },
      {
        headers: {
          "Cache-Control":
            "public, s-maxage=3600, stale-while-revalidate=86400",
        },
      }
    );
  } catch {
    return NextResponse.json({ settings: null });
  }
}
