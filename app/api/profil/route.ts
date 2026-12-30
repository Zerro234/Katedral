import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { headers } from "next/headers";
import { db } from "@/lib/db";
import { desc, eq, like } from "drizzle-orm";
import {
  coupleProfiles,
  marriageApplications,
  stageHistory,
  requiredDocuments,
  notifications,
} from "@/lib/db/schema";
import { nanoid } from "nanoid";
import {
  buildRequiredDocuments,
  normalizeBool,
  normalizeText,
} from "@/lib/marriage-config";
import { getDateKeyInPontianak } from "@/lib/wedding-utils";

function hasOwn(obj: Record<string, unknown>, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(obj, key);
}

export async function POST(req: Request) {
  try {
    const session = await auth.api.getSession({
      headers: await headers(),
    });

    if (!session || session.user.role !== "COUPLE") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = (await req.json()) as Record<string, unknown>;

    const groomName = normalizeText(body.groomName);
    const brideName = normalizeText(body.brideName);
    const groomReligion = normalizeText(body.groomReligion);
    const brideReligion = normalizeText(body.brideReligion);

    if (!groomName || !brideName || !groomReligion || !brideReligion) {
      return NextResponse.json(
        { error: "Data tidak lengkap. Nama dan agama mempelai wajib diisi." },
        { status: 400 }
      );
    }

    const profileData = {
      groomName,
      groomBirthdate: normalizeText(body.groomBirthdate),
      groomReligion,
      groomOccupation: normalizeText(body.groomOccupation),
      groomPhone: normalizeText(body.groomPhone),
      groomBaptismChurch: normalizeText(body.groomBaptismChurch),
      groomFatherName: normalizeText(body.groomFatherName),
      groomMotherName: normalizeText(body.groomMotherName),
      groomParish: normalizeText(body.groomParish),
      groomIsKatedralParishioner: normalizeBool(body.groomIsKatedralParishioner),
      groomMaritalStatus: normalizeText(body.groomMaritalStatus),
      groomSpecialStatus: normalizeText(body.groomSpecialStatus),

      brideName,
      brideBirthdate: normalizeText(body.brideBirthdate),
      brideReligion,
      brideOccupation: normalizeText(body.brideOccupation),
      bridePhone: normalizeText(body.bridePhone),
      brideBaptismChurch: normalizeText(body.brideBaptismChurch),
      brideFatherName: normalizeText(body.brideFatherName),
      brideMotherName: normalizeText(body.brideMotherName),
      brideParish: normalizeText(body.brideParish),
      brideIsKatedralParishioner: normalizeBool(body.brideIsKatedralParishioner),
      brideMaritalStatus: normalizeText(body.brideMaritalStatus),
      brideSpecialStatus: normalizeText(body.brideSpecialStatus),

      witness1Name: normalizeText(body.witness1Name),
      witness2Name: normalizeText(body.witness2Name),

      preferredWeddingDate: normalizeText(body.preferredWeddingDate),
      preferredWeddingTime: normalizeText(body.preferredWeddingTime),
      postMarriageAddress: normalizeText(body.postMarriageAddress),
      ceremonyType: normalizeText(body.ceremonyType),
      couplePhoto: normalizeText(body.couplePhoto),
    };

    // Nomor registrasi berurutan berbasis zona waktu Asia/Pontianak (WIB)
    const dateStr = getDateKeyInPontianak().replace(/-/g, "");
    const prefix = `KP-${dateStr}-`;

    const todayRegistrations = await db
      .select({ registrationNumber: coupleProfiles.registrationNumber })
      .from(coupleProfiles)
      .where(like(coupleProfiles.registrationNumber, `${prefix}%`));

    let maxSeq = 0;
    for (const row of todayRegistrations) {
      const reg = row.registrationNumber ?? "";
      const suffix = reg.startsWith(prefix) ? reg.slice(prefix.length) : "";
      const num = Number.parseInt(suffix, 10);
      if (Number.isFinite(num) && num > maxSeq) maxSeq = num;
    }

    const sequenceStr = String(maxSeq + 1).padStart(3, "0");
    const registrationNumber = `${prefix}${sequenceStr}`;

    const generatedDocs = buildRequiredDocuments(profileData);

    await db.transaction(async (tx) => {
      const profileId = nanoid();
      await tx.insert(coupleProfiles).values({
        id: profileId,
        userId: session.user.id,
        registrationNumber,
        ...profileData,
      });

      const applicationId = nanoid();
      await tx.insert(marriageApplications).values({
        id: applicationId,
        coupleProfileId: profileId,
        currentStage: 1,
        weddingDate: null,
      });

      await tx.insert(stageHistory).values({
        id: nanoid(),
        applicationId,
        stageNumber: 1,
        note: "Pendaftaran baru diterima melalui sistem.",
        changedBy: session.user.id,
      });

      await tx.insert(requiredDocuments).values(
        generatedDocs.map((doc) => ({
          id: nanoid(),
          applicationId,
          documentName: doc.documentName,
          isReceived: false,
          isOptional: doc.isOptional,
          docGroup: doc.docGroup,
        }))
      );

      await tx.insert(notifications).values({
        id: nanoid(),
        userId: session.user.id,
        message: `Selamat! Pendaftaran awal Anda telah berhasil dengan nomor registrasi ${registrationNumber}. Harap tunggu instruksi selanjutnya.`,
        isRead: false,
      });
    });

    return NextResponse.json({ success: true, registrationNumber }, { status: 201 });
  } catch (error) {
    console.error("API Profil POST Error:", error);
    return NextResponse.json(
      { error: "Terjadi kesalahan internal server" },
      { status: 500 }
    );
  }
}

export async function PUT(req: Request) {
  try {
    const session = await auth.api.getSession({
      headers: await headers(),
    });

    if (!session || session.user.role !== "COUPLE") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = (await req.json()) as Record<string, unknown>;
    const id = typeof body.id === "string" ? body.id : "";

    const existingRecords = await db
      .select()
      .from(coupleProfiles)
      .where(eq(coupleProfiles.userId, session.user.id))
      .orderBy(desc(coupleProfiles.createdAt))
      .limit(1);

    const existing = existingRecords[0];
    if (!existing || existing.id !== id) {
      return NextResponse.json(
        { error: "Profil tidak ditemukan atau akses ditolak." },
        { status: 404 }
      );
    }

    const latestApps = await db
      .select()
      .from(marriageApplications)
      .where(eq(marriageApplications.coupleProfileId, existing.id))
      .orderBy(desc(marriageApplications.createdAt))
      .limit(1);
    const latestApp = latestApps[0];

    if (latestApp && latestApp.currentStage !== 1) {
      return NextResponse.json(
        { error: "Profil hanya dapat diubah selama masih berada di Tahap 1." },
        { status: 403 }
      );
    }

    const updatePayload: Record<string, string | boolean | null> = {};
    const textKeys = [
      "groomName",
      "groomBirthdate",
      "groomReligion",
      "groomOccupation",
      "groomPhone",
      "groomBaptismChurch",
      "groomFatherName",
      "groomMotherName",
      "groomParish",
      "groomMaritalStatus",
      "groomSpecialStatus",
      "brideName",
      "brideBirthdate",
      "brideReligion",
      "brideOccupation",
      "bridePhone",
      "brideBaptismChurch",
      "brideFatherName",
      "brideMotherName",
      "brideParish",
      "brideMaritalStatus",
      "brideSpecialStatus",
      "witness1Name",
      "witness2Name",
      "preferredWeddingDate",
      "preferredWeddingTime",
      "postMarriageAddress",
      "ceremonyType",
      "couplePhoto",
    ] as const;

    for (const key of textKeys) {
      if (hasOwn(body, key)) {
        updatePayload[key] = normalizeText(body[key]);
      }
    }

    if (hasOwn(body, "groomIsKatedralParishioner")) {
      updatePayload.groomIsKatedralParishioner = normalizeBool(body.groomIsKatedralParishioner);
    }
    if (hasOwn(body, "brideIsKatedralParishioner")) {
      updatePayload.brideIsKatedralParishioner = normalizeBool(body.brideIsKatedralParishioner);
    }

    const mergedForDocs = {
      groomReligion: (hasOwn(updatePayload, "groomReligion") ? updatePayload.groomReligion : existing.groomReligion) as string | null,
      brideReligion: (hasOwn(updatePayload, "brideReligion") ? updatePayload.brideReligion : existing.brideReligion) as string | null,
      groomBirthdate: (hasOwn(updatePayload, "groomBirthdate") ? updatePayload.groomBirthdate : existing.groomBirthdate) as string | null,
      brideBirthdate: (hasOwn(updatePayload, "brideBirthdate") ? updatePayload.brideBirthdate : existing.brideBirthdate) as string | null,
      groomIsKatedralParishioner: (hasOwn(updatePayload, "groomIsKatedralParishioner") ? updatePayload.groomIsKatedralParishioner : existing.groomIsKatedralParishioner) as boolean | null,
      brideIsKatedralParishioner: (hasOwn(updatePayload, "brideIsKatedralParishioner") ? updatePayload.brideIsKatedralParishioner : existing.brideIsKatedralParishioner) as boolean | null,
      groomMaritalStatus: (hasOwn(updatePayload, "groomMaritalStatus") ? updatePayload.groomMaritalStatus : existing.groomMaritalStatus) as string | null,
      brideMaritalStatus: (hasOwn(updatePayload, "brideMaritalStatus") ? updatePayload.brideMaritalStatus : existing.brideMaritalStatus) as string | null,
      groomSpecialStatus: (hasOwn(updatePayload, "groomSpecialStatus") ? updatePayload.groomSpecialStatus : existing.groomSpecialStatus) as string | null,
      brideSpecialStatus: (hasOwn(updatePayload, "brideSpecialStatus") ? updatePayload.brideSpecialStatus : existing.brideSpecialStatus) as string | null,
    };

    await db.transaction(async (tx) => {
      if (Object.keys(updatePayload).length > 0) {
        await tx
          .update(coupleProfiles)
          .set(updatePayload)
          .where(eq(coupleProfiles.id, id));
      }

      // Sinkron ulang checklist hanya jika belum ada dokumen yang diterima ATAU catatan admin
      if (latestApp && latestApp.currentStage === 1) {
        const existingDocs = await tx
          .select()
          .from(requiredDocuments)
          .where(eq(requiredDocuments.applicationId, latestApp.id));

        const hasAdminActivity = existingDocs.some(
          (d) => Boolean(d.isReceived) || Boolean(d.note && d.note.trim())
        );

        if (!hasAdminActivity) {
          const regenerated = buildRequiredDocuments(mergedForDocs);
          await tx
            .delete(requiredDocuments)
            .where(eq(requiredDocuments.applicationId, latestApp.id));
          await tx.insert(requiredDocuments).values(
            regenerated.map((doc) => ({
              id: nanoid(),
              applicationId: latestApp.id,
              documentName: doc.documentName,
              isReceived: false,
              isOptional: doc.isOptional,
              docGroup: doc.docGroup,
            }))
          );
        }
      }
    });

    return NextResponse.json({ success: true }, { status: 200 });
  } catch (error) {
    console.error("API Profil PUT Error:", error);
    return NextResponse.json(
      { error: "Terjadi kesalahan saat menyimpan perubahan profil." },
      { status: 500 }
    );
  }
}