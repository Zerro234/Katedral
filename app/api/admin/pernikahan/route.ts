import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import {
  marriageApplications,
  requiredDocuments,
  stageHistory,
  notifications,
  coupleProfiles,
  users,
} from "@/lib/db/schema";
import { eq } from "drizzle-orm";
import { nanoid } from "nanoid";
import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { invalidateHomeCache } from "@/lib/home-data";
import {
  MAX_STAGE,
  PAYMENT_STATUS_LABELS,
  STAGE_NAMES,
  STAGE_STATUS,
  buildRequiredDocuments,
  formatWeddingDateIndoWithWeekday,
  isRequiredDocComplete,
  normalizeText,
} from "@/lib/marriage-config";
import {
  DEFAULT_WEDDING_LOCATION,
  formatWeddingTimeIndo,
} from "@/lib/wedding-utils";
import {
  sendStageAdvanceEmail,
  sendCancellationEmail,
  sendCeremonyScheduleEmail,
  sendStage4AdminSopEmail,
  sendRollbackStageEmail,
} from "@/lib/email";

const ALLOWED_PAYMENT_STATUSES = new Set([
  "BELUM_DITAGIH",
  "MENUNGGU_PEMBAYARAN",
  "LUNAS",
]);

function syncHomeCache(applicationId?: string) {
  try {
    invalidateHomeCache();
    revalidatePath("/");
    revalidatePath("/admin/pernikahan");
    if (applicationId) {
      revalidatePath(`/admin/pernikahan/${applicationId}`);
    }
  } catch (err) {
    console.error("syncHomeCache warning:", err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await auth.api.getSession({
      headers: await headers(),
    });

    if (!session || session.user.role !== "ADMIN") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const adminId = session.user.id;
    const body = (await req.json()) as Record<string, unknown>;
    const action = typeof body.action === "string" ? body.action : "";
    const applicationId = typeof body.applicationId === "string" ? body.applicationId : "";

    if (!applicationId) {
      return NextResponse.json({ error: "Missing applicationId" }, { status: 400 });
    }

    const now = new Date();

    const apps = await db
      .select()
      .from(marriageApplications)
      .where(eq(marriageApplications.id, applicationId))
      .limit(1);
    if (apps.length === 0) {
      return NextResponse.json({ error: "Application not found" }, { status: 404 });
    }
    const app = apps[0];

    const profiles = await db
      .select()
      .from(coupleProfiles)
      .where(eq(coupleProfiles.id, app.coupleProfileId))
      .limit(1);
    const coupleProfile = profiles[0];
    const coupleUserId = coupleProfile?.userId;

    let coupleEmail = "";
    let coupleName = "";
    if (coupleUserId) {
      const userRecord = await db
        .select({ email: users.email, name: users.name })
        .from(users)
        .where(eq(users.id, coupleUserId))
        .limit(1);
      coupleEmail = userRecord[0]?.email || "";
      coupleName = userRecord[0]?.name || "";
    }

    if (action === "TOGGLE_DOC") {
      const docId = typeof body.docId === "string" ? body.docId : "";
      const isReceived = Boolean(body.isReceived);
      if (!docId) {
        return NextResponse.json({ error: "Missing docId" }, { status: 400 });
      }
      const updateDoc: {
        isReceived: boolean;
        receivedAt: Date | null;
        note?: string | null;
      } = {
        isReceived,
        receivedAt: isReceived ? now : null,
      };
      if (Object.prototype.hasOwnProperty.call(body, "note")) {
        updateDoc.note = normalizeText(body.note);
      }
      await db
        .update(requiredDocuments)
        .set(updateDoc)
        .where(eq(requiredDocuments.id, docId));
      return NextResponse.json({ success: true });
    }

    if (action === "ADVANCE_STAGE") {
      const currentStage = app.currentStage ?? 1;
      if (
        currentStage === STAGE_STATUS.CANCELED ||
        currentStage === STAGE_STATUS.PENDING_REREGISTRATION
      ) {
        return NextResponse.json({ error: "Application is not active" }, { status: 400 });
      }

      const newStage = currentStage + 1;
      if (newStage > MAX_STAGE) {
        return NextResponse.json({ error: "Already at max stage" }, { status: 400 });
      }

      // Validasi dokumen wajib sebelum naik ke Tahap 4 (Kanonik)
      if (newStage === 4) {
        const docs = await db
          .select({
            isReceived: requiredDocuments.isReceived,
            isOptional: requiredDocuments.isOptional,
          })
          .from(requiredDocuments)
          .where(eq(requiredDocuments.applicationId, applicationId));
        if (!isRequiredDocComplete(docs)) {
          return NextResponse.json(
            { error: "missing_required_docs_for_stage_4" },
            { status: 400 }
          );
        }
      }

      // Validasi Romo + Tanggal Pemberkatan sebelum masuk ke Tahap 6 (Pemberkatan)
      if (newStage === 6) {
        if (!app.priestId || !app.weddingDate) {
          return NextResponse.json(
            { error: "missing_requirements_for_stage_6" },
            { status: 400 }
          );
        }
      }

      await db
        .update(marriageApplications)
        .set({ currentStage: newStage, updatedAt: now })
        .where(eq(marriageApplications.id, applicationId));

      let note = `Pendaftaran Anda telah dinaikkan ke Tahap ${newStage}: ${STAGE_NAMES[newStage - 1]}.`;
      if (newStage === 5) {
        note =
          "Penyelidikan Kanonik telah selesai. Pendaftaran Anda memasuki tahap Pengumuman Pernikahan (3 minggu) dan penyelesaian administrasi.";
      } else if (newStage === 6) {
        note =
          "Selamat! Pengumuman dan persyaratan sudah lengkap. Silakan bersiap menuju hari Pemberkatan Nikah. Tuhan memberkati.";
      } else if (newStage === 7) {
        note =
          "Pemberkatan nikah telah dilaksanakan. Silakan mengambil Surat Kawin di Sekretariat Paroki pada jam kerja.";
      }

      await db.insert(stageHistory).values({
        id: nanoid(),
        applicationId,
        stageNumber: newStage,
        note,
        changedBy: adminId,
        changedAt: now,
      });

      if (coupleUserId) {
        await db.insert(notifications).values({
          id: nanoid(),
          userId: coupleUserId,
          message: note,
          isRead: false,
          createdAt: now,
        });

        if (newStage === 4) {
          await db.insert(notifications).values({
            id: nanoid(),
            userId: coupleUserId,
            message:
              "Penyelidikan Kanonik sedang berlangsung. Setelah tahap ini dinyatakan selesai oleh pihak gereja, calon pengantin akan diarahkan untuk mengikuti proses administratif berikut: Pembayaran Administrasi, Pengumuman Gereja (3 Minggu), dan Gladi Bersih. Informasi jadwal dan ketentuan akan disampaikan oleh Admin Sekretariat.",
            isRead: false,
            createdAt: now,
          });
        }
      }

      if (coupleEmail && coupleProfile) {
        sendStageAdvanceEmail({
          to: coupleEmail,
          name: coupleName,
          regNum: coupleProfile.registrationNumber || "",
          newStage,
          stageName: STAGE_NAMES[newStage - 1],
          note,
        }).catch(console.error);

        if (newStage === 4) {
          sendStage4AdminSopEmail({
            to: coupleEmail,
            name: coupleName,
            regNum: coupleProfile.registrationNumber || "",
          }).catch(console.error);
        }
      }

      if (newStage >= 5) syncHomeCache(applicationId);

      return NextResponse.json({ success: true, newStage });
    }

    if (action === "ROLLBACK_STAGE") {
      const note = normalizeText(body.note);
      const currentStage = app.currentStage ?? 1;
      if (currentStage <= 1 || currentStage > MAX_STAGE) {
        return NextResponse.json({ error: "Invalid stage for rollback" }, { status: 400 });
      }
      if (!note) {
        return NextResponse.json({ error: "Alasan pengembalian wajib diisi." }, { status: 400 });
      }

      const newStage = currentStage - 1;
      const rollbackNote = `Tahap dikembalikan dari Tahap ${currentStage} ke Tahap ${newStage}. Alasan: ${note}`;

      await db
        .update(marriageApplications)
        .set({ currentStage: newStage, updatedAt: now })
        .where(eq(marriageApplications.id, applicationId));

      await db.insert(stageHistory).values({
        id: nanoid(),
        applicationId,
        stageNumber: newStage,
        note: rollbackNote,
        changedBy: adminId,
        changedAt: now,
      });

      if (coupleUserId) {
        await db.insert(notifications).values({
          id: nanoid(),
          userId: coupleUserId,
          message: `Pendaftaran Anda dikembalikan ke Tahap ${newStage} (${STAGE_NAMES[newStage - 1]}). Silakan periksa informasi dari Admin Sekretariat.`,
          isRead: false,
          createdAt: now,
        });
      }

      if (coupleEmail && coupleProfile) {
        sendRollbackStageEmail({
          to: coupleEmail,
          name: coupleName,
          regNum: coupleProfile.registrationNumber || "",
          newStage,
          stageName: STAGE_NAMES[newStage - 1],
          reason: note,
        }).catch(console.error);
      }

      if (currentStage >= 5 || newStage >= 5) syncHomeCache(applicationId);

      return NextResponse.json({ success: true, newStage });
    }

    if (action === "SEND_NOTE") {
      const note = normalizeText(body.note);
      if (!note) {
        return NextResponse.json({ error: "Catatan tidak boleh kosong." }, { status: 400 });
      }

      await db.insert(stageHistory).values({
        id: nanoid(),
        applicationId,
        stageNumber: app.currentStage,
        note,
        changedBy: adminId,
        changedAt: now,
      });

      if (coupleUserId) {
        await db.insert(notifications).values({
          id: nanoid(),
          userId: coupleUserId,
          message: `Pesan baru dari sekretariat: "${note}"`,
          isRead: false,
          createdAt: now,
        });
      }

      return NextResponse.json({ success: true });
    }

    if (action === "APPROVE_REREGISTRATION") {
      if (app.currentStage !== STAGE_STATUS.PENDING_REREGISTRATION) {
        return NextResponse.json(
          { error: "Aplikasi tidak berstatus menunggu daftar ulang." },
          { status: 400 }
        );
      }

      const newAppId = nanoid();
      const generatedDocs = buildRequiredDocuments(coupleProfile ?? {});

      await db.transaction(async (tx) => {
        await tx
          .update(marriageApplications)
          .set({ currentStage: STAGE_STATUS.CANCELED, updatedAt: now })
          .where(eq(marriageApplications.id, applicationId));

        await tx.insert(marriageApplications).values({
          id: newAppId,
          coupleProfileId: app.coupleProfileId,
          currentStage: 1,
          isReregistration: true,
          previousApplicationId: app.id,
          createdAt: now,
          updatedAt: now,
        });

        await tx.insert(requiredDocuments).values(
          generatedDocs.map((doc) => ({
            id: nanoid(),
            applicationId: newAppId,
            documentName: doc.documentName,
            isReceived: false,
            isOptional: doc.isOptional,
            docGroup: doc.docGroup,
          }))
        );

        await tx.insert(stageHistory).values({
          id: nanoid(),
          applicationId: newAppId,
          stageNumber: 1,
          note: "Pendaftaran ulang disetujui. Formulir baru telah dibuat.",
          changedBy: adminId,
          changedAt: now,
        });

        if (coupleUserId) {
          await tx.insert(notifications).values({
            id: nanoid(),
            userId: coupleUserId,
            message:
              "Pengajuan daftar ulang Anda telah disetujui! Formulir pendaftaran baru telah dibuat, silakan lengkapi kembali dokumen Anda.",
            isRead: false,
            createdAt: now,
          });
        }
      });

      syncHomeCache(applicationId);
      return NextResponse.json({ success: true, newAppId });
    }

    if (action === "CANCEL_APPLICATION") {
      const note = normalizeText(body.note);
      if (!note) {
        return NextResponse.json({ error: "Alasan pembatalan wajib diisi." }, { status: 400 });
      }
      const cancelNote = `Pendaftaran dibatalkan: ${note}`;

      await db
        .update(marriageApplications)
        .set({ currentStage: STAGE_STATUS.CANCELED, updatedAt: now })
        .where(eq(marriageApplications.id, applicationId));

      await db.insert(stageHistory).values({
        id: nanoid(),
        applicationId,
        stageNumber: STAGE_STATUS.CANCELED,
        note: cancelNote,
        changedBy: adminId,
        changedAt: now,
      });

      if (coupleUserId) {
        await db.insert(notifications).values({
          id: nanoid(),
          userId: coupleUserId,
          message: cancelNote,
          isRead: false,
          createdAt: now,
        });
      }

      if (coupleEmail && coupleProfile) {
        sendCancellationEmail({
          to: coupleEmail,
          name: coupleName,
          regNum: coupleProfile.registrationNumber || "",
          reason: note,
        }).catch(console.error);
      }

      if (app.currentStage === 5 || app.currentStage === 6) {
        syncHomeCache(applicationId);
      }

      return NextResponse.json({ success: true });
    }

    if (action === "SET_WEDDING_DATE") {
      const weddingDate = normalizeText(body.weddingDate);
      const hasLocation = Object.prototype.hasOwnProperty.call(body, "weddingLocation");
      const nextLocation = hasLocation
        ? normalizeText(body.weddingLocation)
        : app.weddingLocation;

      await db
        .update(marriageApplications)
        .set({
          weddingDate,
          weddingLocation: nextLocation,
          updatedAt: now,
        })
        .where(eq(marriageApplications.id, applicationId));

      if (coupleUserId && weddingDate) {
        const dateStr = formatWeddingDateIndoWithWeekday(weddingDate);
        const timeStr = weddingDate.includes("T")
          ? ` pukul ${formatWeddingTimeIndo(null, weddingDate)}`
          : "";
        const locationLabel = nextLocation || DEFAULT_WEDDING_LOCATION;
        await db.insert(notifications).values({
          id: nanoid(),
          userId: coupleUserId,
          message: `🎉 Jadwal Pemberkatan Anda telah ditetapkan: ${dateStr}${timeStr} di ${locationLabel}. Selamat!`,
          isRead: false,
          createdAt: now,
        });
      }

      if (coupleEmail && coupleProfile && weddingDate) {
        sendCeremonyScheduleEmail({
          to: coupleEmail,
          name: coupleName,
          regNum: coupleProfile.registrationNumber || "",
          weddingDate,
          weddingLocation: nextLocation,
        }).catch(console.error);
      }

      if (app.currentStage === 5 || app.currentStage === 6) {
        syncHomeCache(applicationId);
      }

      return NextResponse.json({ success: true });
    }

    if (action === "ASSIGN_PRIEST") {
      const priestId = normalizeText(body.priestId);
      await db
        .update(marriageApplications)
        .set({ priestId, updatedAt: now })
        .where(eq(marriageApplications.id, applicationId));
      return NextResponse.json({ success: true });
    }

    if (action === "TOGGLE_HIDE_ANNOUNCEMENT") {
      const hideFromAnnouncement = Boolean(body.hideFromAnnouncement);
      await db
        .update(marriageApplications)
        .set({ hideFromAnnouncement, updatedAt: now })
        .where(eq(marriageApplications.id, applicationId));

      await db.insert(stageHistory).values({
        id: nanoid(),
        applicationId,
        stageNumber: app.currentStage,
        note: hideFromAnnouncement
          ? "Pengumuman pernikahan disembunyikan dari halaman publik."
          : "Pengumuman pernikahan kembali ditampilkan di halaman publik.",
        changedBy: adminId,
        changedAt: now,
      });

      syncHomeCache(applicationId);
      return NextResponse.json({ success: true, hideFromAnnouncement });
    }

    if (action === "UPDATE_PAYMENT") {
      const paymentStatus =
        typeof body.paymentStatus === "string" ? body.paymentStatus : "";
      if (!ALLOWED_PAYMENT_STATUSES.has(paymentStatus)) {
        return NextResponse.json({ error: "Status pembayaran tidak valid." }, { status: 400 });
      }
      const paymentNote = normalizeText(body.paymentNote);
      const paidAt = paymentStatus === "LUNAS" ? app.paidAt ?? now : null;

      await db
        .update(marriageApplications)
        .set({
          paymentStatus,
          paymentNote,
          paidAt,
          updatedAt: now,
        })
        .where(eq(marriageApplications.id, applicationId));

      const label = PAYMENT_STATUS_LABELS[paymentStatus] ?? paymentStatus;
      const historyNote = paymentNote
        ? `Status pembayaran administrasi: ${label}. Catatan: ${paymentNote}`
        : `Status pembayaran administrasi: ${label}.`;

      await db.insert(stageHistory).values({
        id: nanoid(),
        applicationId,
        stageNumber: app.currentStage,
        note: historyNote,
        changedBy: adminId,
        changedAt: now,
      });

      if (
        coupleUserId &&
        (paymentStatus === "MENUNGGU_PEMBAYARAN" || paymentStatus === "LUNAS")
      ) {
        await db.insert(notifications).values({
          id: nanoid(),
          userId: coupleUserId,
          message:
            paymentStatus === "LUNAS"
              ? "Pembayaran administrasi pernikahan Anda telah diterima (LUNAS). Terima kasih."
              : `Silakan menyelesaikan pembayaran administrasi pernikahan Anda.${paymentNote ? ` Catatan: ${paymentNote}` : ""}`,
          isRead: false,
          createdAt: now,
        });
      }

      return NextResponse.json({
        success: true,
        paymentStatus,
        paidAt: paidAt ? paidAt.toISOString() : null,
      });
    }

    if (action === "RECORD_CERTIFICATE_PICKUP") {
      const clear = Boolean(body.clear);
      if (clear) {
        await db
          .update(marriageApplications)
          .set({
            certificatePickedUpAt: null,
            certificatePickedUpBy: null,
            updatedAt: now,
          })
          .where(eq(marriageApplications.id, applicationId));

        await db.insert(stageHistory).values({
          id: nanoid(),
          applicationId,
          stageNumber: app.currentStage,
          note: "Catatan pengambilan Surat Kawin dibatalkan oleh admin.",
          changedBy: adminId,
          changedAt: now,
        });

        return NextResponse.json({
          success: true,
          certificatePickedUpAt: null,
          certificatePickedUpBy: null,
        });
      }

      const certificatePickedUpBy = normalizeText(body.certificatePickedUpBy);
      if (!certificatePickedUpBy) {
        return NextResponse.json(
          { error: "Nama pengambil Surat Kawin wajib diisi." },
          { status: 400 }
        );
      }

      await db
        .update(marriageApplications)
        .set({
          certificatePickedUpAt: now,
          certificatePickedUpBy,
          updatedAt: now,
        })
        .where(eq(marriageApplications.id, applicationId));

      await db.insert(stageHistory).values({
        id: nanoid(),
        applicationId,
        stageNumber: app.currentStage,
        note: `Surat Kawin telah diambil oleh: ${certificatePickedUpBy}.`,
        changedBy: adminId,
        changedAt: now,
      });

      if (coupleUserId) {
        await db.insert(notifications).values({
          id: nanoid(),
          userId: coupleUserId,
          message: `Surat Kawin Anda telah tercatat diambil oleh ${certificatePickedUpBy}.`,
          isRead: false,
          createdAt: now,
        });
      }

      return NextResponse.json({
        success: true,
        certificatePickedUpAt: now.toISOString(),
        certificatePickedUpBy,
      });
    }

    return NextResponse.json({ error: "Invalid action" }, { status: 400 });
  } catch (error) {
    console.error("Admin API Error:", error);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}