"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  Check,
  X,
  Send,
  ArrowUpCircle,
  ArrowDownCircle,
  Trash2,
  UserCheck,
  CalendarDays,
  History,
  Calendar as CalendarIcon,
  AlertTriangle,
  Loader2,
  MapPin,
  EyeOff,
  Eye,
  CreditCard,
  Award,
} from "lucide-react";
import { format } from "date-fns";
import { toast } from "sonner";
import { id as localeId } from "date-fns/locale";
import { cn } from "@/lib/utils";
import { Calendar } from "@/components/ui/calendar";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  MAX_STAGE,
  PAYMENT_STATUS_LABELS,
  STAGE_NAMES,
  STAGE_STATUS,
  countDocs,
  formatWeddingDateIndoWithWeekday,
  getStageLabel,
  isRequiredDocComplete,
} from "@/lib/marriage-config";
import {
  DEFAULT_WEDDING_LOCATION,
  extractWeddingDateKey,
  formatWeddingDateIndo,
  formatWeddingTimeIndo,
} from "@/lib/wedding-utils";

type PreviousApp = {
  regNum: string | null;
  createdAt: Date | null;
  canceledAt: Date | null;
  cancelReason: string | null;
} | null;

type DocRow = {
  id: string;
  documentName: string | null;
  isReceived: boolean | null;
  receivedAt: Date | null;
  isOptional?: boolean | null;
  docGroup?: string | null;
  note?: string | null;
};

const ERROR_MESSAGES: Record<string, string> = {
  missing_required_docs_for_stage_4:
    "Validasi semua dokumen wajib terlebih dahulu sebelum naik ke Tahap 4.",
  missing_requirements_for_stage_6:
    "Penugasan Romo dan Tanggal Pemberkatan harus diisi sebelum masuk ke Tahap 6.",
};

function parseLocalDate(raw: string): Date | undefined {
  const key = extractWeddingDateKey(raw);
  if (!key) return undefined;
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, m - 1, d);
}

export default function DetailClient({
  application,
  docs,
  history,
  priests,
  previousApp,
}: {
  application: Record<string, string | number | null | undefined | boolean>;
  docs: DocRow[];
  history: Array<{ stageNumber: number | null; note: string | null; changedAt: Date | null }>;
  priests: Array<{ id: string; name: string; email: string }>;
  previousApp: PreviousApp;
}) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [note, setNote] = useState("");
  const [selectedPriest, setSelectedPriest] = useState<string>(
    (application.priestId as string) || ""
  );
  const [loadingPriest, setLoadingPriest] = useState(false);

  const existingDate = (application.weddingDate as string) || "";
  const [dateObj, setDateObj] = useState<Date | undefined>(() =>
    existingDate ? parseLocalDate(existingDate) : undefined
  );
  const ceremonyDate = dateObj ? format(dateObj, "yyyy-MM-dd") : "";
  const [ceremonyTime, setCeremonyTime] = useState(
    existingDate && existingDate.includes("T") ? existingDate.substring(11, 16) : ""
  );
  const [weddingLocation, setWeddingLocation] = useState(
    (application.weddingLocation as string) || DEFAULT_WEDDING_LOCATION
  );
  const [loadingCeremony, setLoadingCeremony] = useState(false);

  const [hideFromAnnouncement, setHideFromAnnouncement] = useState(
    Boolean(application.hideFromAnnouncement)
  );
  const [loadingHide, setLoadingHide] = useState(false);

  const [paymentStatus, setPaymentStatus] = useState<string>(
    (application.paymentStatus as string) || "BELUM_DITAGIH"
  );
  const [paymentNote, setPaymentNote] = useState<string>(
    (application.paymentNote as string) || ""
  );
  const [loadingPayment, setLoadingPayment] = useState(false);

  const [pickupBy, setPickupBy] = useState<string>(
    (application.certificatePickedUpBy as string) || ""
  );
  const [loadingPickup, setLoadingPickup] = useState(false);

  const [showCancelModal, setShowCancelModal] = useState(false);
  const [cancelReason, setCancelReason] = useState("");

  const [showAdvanceModal, setShowAdvanceModal] = useState(false);
  const [advanceLoading, setAdvanceLoading] = useState(false);

  const [showRollbackModal, setShowRollbackModal] = useState(false);
  const [rollbackReason, setRollbackReason] = useState("");
  const [rollbackLoading, setRollbackLoading] = useState(false);

  const [showApproveReregModal, setShowApproveReregModal] = useState(false);
  const [approveReregLoading, setApproveReregLoading] = useState(false);

  const [localDocs, setLocalDocs] = useState<DocRow[]>(docs);
  const [loadingZip, setLoadingZip] = useState(false);

  const postAction = async (payload: Record<string, unknown>) => {
    const res = await fetch("/api/admin/pernikahan", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ applicationId: application.id, ...payload }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const code = typeof data.error === "string" ? data.error : "";
      throw new Error(ERROR_MESSAGES[code] || code || "Permintaan gagal diproses.");
    }
    return data as Record<string, unknown>;
  };

  const handleDownloadZip = async () => {
    setLoadingZip(true);
    try {
      const JSZip = (await import("jszip")).default;
      const { saveAs } = await import("file-saver");

      const zip = new JSZip();
      const coupleName = `${application.groomName?.toString().replace(/\s+/g, "_") || "Pria"}_dan_${application.brideName?.toString().replace(/\s+/g, "_") || "Wanita"}`;

      if (application.couplePhoto) {
        const response = await fetch(application.couplePhoto as string);
        const blob = await response.blob();
        zip.file(`Foto_Pasangan_${coupleName}.jpg`, blob);
      } else {
        if (application.groomPhoto) {
          const response = await fetch(application.groomPhoto as string);
          const blob = await response.blob();
          zip.file(`Foto_Pria_${application.groomName?.toString().replace(/\s+/g, "_") || "TanpaNama"}.jpg`, blob);
        }
        if (application.bridePhoto) {
          const response = await fetch(application.bridePhoto as string);
          const blob = await response.blob();
          zip.file(`Foto_Wanita_${application.brideName?.toString().replace(/\s+/g, "_") || "TanpaNama"}.jpg`, blob);
        }
      }

      const content = await zip.generateAsync({ type: "blob" });
      saveAs(content, `Foto_Pernikahan_${coupleName}.zip`);
    } catch (error) {
      console.error("Gagal mendownload ZIP:", error);
      toast.error("Terjadi kesalahan saat mengunduh foto ZIP. Mungkin masalah koneksi atau hak akses CORS.");
    } finally {
      setLoadingZip(false);
    }
  };

  const handleToggleDoc = async (docId: string, currentStatus: boolean) => {
    const prevSnapshot = localDocs;
    const newStatus = !currentStatus;
    setLocalDocs((prev) => prev.map((d) => (d.id === docId ? { ...d, isReceived: newStatus } : d)));
    try {
      await postAction({ action: "TOGGLE_DOC", docId, isReceived: newStatus });
      router.refresh();
    } catch (err) {
      setLocalDocs(prevSnapshot);
      toast.error(err instanceof Error ? err.message : "Gagal menyimpan status dokumen.");
    }
  };

  const handleAdvanceStage = async () => {
    setAdvanceLoading(true);
    try {
      const data = await postAction({ action: "ADVANCE_STAGE" });
      setShowAdvanceModal(false);
      router.refresh();
      const ns = typeof data.newStage === "number" ? data.newStage : currentStage + 1;
      toast.success(`Berhasil dinaikkan ke ${getStageLabel(ns)}!`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal menaikkan tahap.");
    } finally {
      setAdvanceLoading(false);
    }
  };

  const handleRollbackStage = async () => {
    if (!rollbackReason.trim()) return;
    setRollbackLoading(true);
    try {
      const data = await postAction({ action: "ROLLBACK_STAGE", note: rollbackReason });
      setShowRollbackModal(false);
      setRollbackReason("");
      router.refresh();
      const ns = typeof data.newStage === "number" ? data.newStage : currentStage - 1;
      toast.success(`Berhasil dikembalikan ke ${getStageLabel(ns)}.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal mengembalikan tahap.");
    } finally {
      setRollbackLoading(false);
    }
  };

  const handleSendNote = async () => {
    if (!note.trim()) return;
    setLoading(true);
    try {
      await postAction({ action: "SEND_NOTE", note });
      setNote("");
      router.refresh();
      toast.success("Catatan berhasil dikirim ke dasbor pasangan!");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal mengirim catatan.");
    } finally {
      setLoading(false);
    }
  };

  const handleCancelApplication = async () => {
    if (!cancelReason.trim()) return;
    setLoading(true);
    try {
      await postAction({ action: "CANCEL_APPLICATION", note: cancelReason });
      setShowCancelModal(false);
      setCancelReason("");
      router.refresh();
      toast.success("Pendaftaran telah dibatalkan.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal membatalkan pendaftaran.");
    } finally {
      setLoading(false);
    }
  };

  const handleApproveReregistration = async () => {
    setApproveReregLoading(true);
    try {
      const data = await postAction({ action: "APPROVE_REREGISTRATION" });
      setShowApproveReregModal(false);
      toast.success("Daftar ulang disetujui! Formulir baru telah dibuat.");
      if (typeof data.newAppId === "string" && data.newAppId) {
        router.push(`/admin/pernikahan/${data.newAppId}`);
      } else {
        router.refresh();
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal menyetujui daftar ulang.");
    } finally {
      setApproveReregLoading(false);
    }
  };

  const handleAssignPriest = async () => {
    setLoadingPriest(true);
    try {
      await postAction({ action: "ASSIGN_PRIEST", priestId: selectedPriest || null });
      router.refresh();
      toast.success("Penugasan Romo berhasil disimpan.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal menyimpan penugasan Romo.");
    } finally {
      setLoadingPriest(false);
    }
  };

  const handleSetCeremony = async () => {
    if (!ceremonyDate) return;
    setLoadingCeremony(true);
    try {
      const weddingDate = ceremonyTime ? `${ceremonyDate}T${ceremonyTime}` : ceremonyDate;
      await postAction({
        action: "SET_WEDDING_DATE",
        weddingDate,
        weddingLocation: weddingLocation.trim() || null,
      });
      router.refresh();
      toast.success("Jadwal & lokasi pemberkatan berhasil disimpan.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal menyimpan jadwal pemberkatan.");
    } finally {
      setLoadingCeremony(false);
    }
  };

  const handleToggleHide = async () => {
    setLoadingHide(true);
    const next = !hideFromAnnouncement;
    try {
      await postAction({ action: "TOGGLE_HIDE_ANNOUNCEMENT", hideFromAnnouncement: next });
      setHideFromAnnouncement(next);
      router.refresh();
      toast.success(
        next
          ? "Pengumuman disembunyikan dari halaman publik."
          : "Pengumuman kembali tampil di halaman publik."
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal mengubah visibilitas pengumuman.");
    } finally {
      setLoadingHide(false);
    }
  };

  const handleUpdatePayment = async () => {
    setLoadingPayment(true);
    try {
      await postAction({
        action: "UPDATE_PAYMENT",
        paymentStatus,
        paymentNote: paymentNote.trim() || null,
      });
      router.refresh();
      toast.success("Status pembayaran administrasi disimpan.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal menyimpan status pembayaran.");
    } finally {
      setLoadingPayment(false);
    }
  };

  const handleRecordPickup = async (clear = false) => {
    if (!clear && !pickupBy.trim()) return;
    setLoadingPickup(true);
    try {
      await postAction({
        action: "RECORD_CERTIFICATE_PICKUP",
        certificatePickedUpBy: clear ? null : pickupBy.trim(),
        clear,
      });
      if (clear) setPickupBy("");
      router.refresh();
      toast.success(
        clear ? "Catatan pengambilan Surat Kawin dibatalkan." : "Pengambilan Surat Kawin tercatat."
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal menyimpan data Surat Kawin.");
    } finally {
      setLoadingPickup(false);
    }
  };

  const currentStage = Number(application.currentStage ?? 1);
  const isCanceled =
    currentStage === STAGE_STATUS.CANCELED ||
    currentStage === STAGE_STATUS.PENDING_REREGISTRATION;
  const docStats = countDocs(localDocs);
  const requiredDocsComplete = isRequiredDocComplete(localDocs);
  const isStage3PendingDocs = currentStage === 3 && !requiredDocsComplete;
  const isMissingStage6Requirements =
    currentStage === 5 && (!application.priestId || !application.weddingDate);

  const parishionerLabel = (val: unknown) => {
    if (val === true) return "Ya (Umat Katedral)";
    if (val === false) return "Tidak (Luar Paroki / Lainnya)";
    return "—";
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      {/* Kolom Kiri: Profil & Dokumen */}
      <div className="lg:col-span-2 space-y-6">
        {/* Kartu Data Pasangan */}
        <div className="bg-white rounded-xl border border-[#DDD8D0] shadow-sm overflow-hidden">
          <div className="bg-[#FAF7F2] px-6 py-4 border-b border-[#EDE8DF] flex items-center justify-between">
            <h3 className="font-bold text-[#3D2B1F] uppercase tracking-wide text-sm">Data Mempelai</h3>
            {(application.couplePhoto || application.groomPhoto || application.bridePhoto) && (
              <button
                onClick={handleDownloadZip}
                disabled={loadingZip}
                className="flex items-center gap-2 text-xs font-bold text-white bg-[#2D6A4F] px-3 py-1.5 rounded hover:bg-[#1f4a37] transition-colors disabled:opacity-50"
              >
                {loadingZip ? "Menyiapkan ZIP..." : "⬇ Download ZIP Foto"}
              </button>
            )}
          </div>
          <div className="p-6 grid grid-cols-1 md:grid-cols-2 gap-8">
            <div>
              <h4 className="font-bold text-[#B8960C] mb-4 border-b border-[#EDE8DF] pb-2">Calon Suami</h4>
              <div className="space-y-3 text-sm">
                <div><span className="block text-xs text-[#A89880] uppercase">Nama</span> <span className="font-medium text-[#3D2B1F]">{application.groomName}</span></div>
                <div><span className="block text-xs text-[#A89880] uppercase">Tgl Lahir</span> <span className="font-medium text-[#3D2B1F]">{application.groomBirthdate ? formatWeddingDateIndo(application.groomBirthdate as string) : "—"}</span></div>
                <div><span className="block text-xs text-[#A89880] uppercase">Agama</span> <span className="font-medium text-[#3D2B1F]">{application.groomReligion || "—"}</span></div>
                <div><span className="block text-xs text-[#A89880] uppercase">Pekerjaan</span> <span className="font-medium text-[#3D2B1F]">{application.groomOccupation || "—"}</span></div>
                <div><span className="block text-xs text-[#A89880] uppercase">Telepon</span> <span className="font-medium text-[#3D2B1F]">{application.groomPhone || "—"}</span></div>
                <div><span className="block text-xs text-[#A89880] uppercase">Tempat Baptis</span> <span className="font-medium text-[#3D2B1F]">{application.groomBaptismChurch || "—"}</span></div>
                <div><span className="block text-xs text-[#A89880] uppercase">Paroki Domisili</span> <span className="font-medium text-[#3D2B1F]">{application.groomParish || "—"}</span></div>
                <div><span className="block text-xs text-[#A89880] uppercase">Umat Katedral</span> <span className="font-medium text-[#3D2B1F]">{parishionerLabel(application.groomIsKatedralParishioner)}</span></div>
                <div><span className="block text-xs text-[#A89880] uppercase">Status Pernikahan</span> <span className="font-medium text-[#3D2B1F]">{application.groomMaritalStatus || "—"}</span></div>
                {application.groomSpecialStatus && (
                  <div><span className="block text-xs text-[#A89880] uppercase">Status Khusus</span> <span className="font-medium text-[#3D2B1F]">{application.groomSpecialStatus}</span></div>
                )}
                <div><span className="block text-xs text-[#A89880] uppercase">Nama Ayah</span> <span className="font-medium text-[#3D2B1F]">{application.groomFatherName || "—"}</span></div>
                <div><span className="block text-xs text-[#A89880] uppercase">Nama Ibu</span> <span className="font-medium text-[#3D2B1F]">{application.groomMotherName || "—"}</span></div>
              </div>
            </div>
            <div>
              <h4 className="font-bold text-[#B8960C] mb-4 border-b border-[#EDE8DF] pb-2">Calon Isteri</h4>
              <div className="space-y-3 text-sm">
                <div><span className="block text-xs text-[#A89880] uppercase">Nama</span> <span className="font-medium text-[#3D2B1F]">{application.brideName}</span></div>
                <div><span className="block text-xs text-[#A89880] uppercase">Tgl Lahir</span> <span className="font-medium text-[#3D2B1F]">{application.brideBirthdate ? formatWeddingDateIndo(application.brideBirthdate as string) : "—"}</span></div>
                <div><span className="block text-xs text-[#A89880] uppercase">Agama</span> <span className="font-medium text-[#3D2B1F]">{application.brideReligion || "—"}</span></div>
                <div><span className="block text-xs text-[#A89880] uppercase">Pekerjaan</span> <span className="font-medium text-[#3D2B1F]">{application.brideOccupation || "—"}</span></div>
                <div><span className="block text-xs text-[#A89880] uppercase">Telepon</span> <span className="font-medium text-[#3D2B1F]">{application.bridePhone || "—"}</span></div>
                <div><span className="block text-xs text-[#A89880] uppercase">Tempat Baptis</span> <span className="font-medium text-[#3D2B1F]">{application.brideBaptismChurch || "—"}</span></div>
                <div><span className="block text-xs text-[#A89880] uppercase">Paroki Domisili</span> <span className="font-medium text-[#3D2B1F]">{application.brideParish || "—"}</span></div>
                <div><span className="block text-xs text-[#A89880] uppercase">Umat Katedral</span> <span className="font-medium text-[#3D2B1F]">{parishionerLabel(application.brideIsKatedralParishioner)}</span></div>
                <div><span className="block text-xs text-[#A89880] uppercase">Status Pernikahan</span> <span className="font-medium text-[#3D2B1F]">{application.brideMaritalStatus || "—"}</span></div>
                {application.brideSpecialStatus && (
                  <div><span className="block text-xs text-[#A89880] uppercase">Status Khusus</span> <span className="font-medium text-[#3D2B1F]">{application.brideSpecialStatus}</span></div>
                )}
                <div><span className="block text-xs text-[#A89880] uppercase">Nama Ayah</span> <span className="font-medium text-[#3D2B1F]">{application.brideFatherName || "—"}</span></div>
                <div><span className="block text-xs text-[#A89880] uppercase">Nama Ibu</span> <span className="font-medium text-[#3D2B1F]">{application.brideMotherName || "—"}</span></div>
              </div>
            </div>
          </div>
        </div>

        {/* Kartu Informasi Perkawinan */}
        <div className="bg-white rounded-xl border border-[#DDD8D0] shadow-sm overflow-hidden">
          <div className="bg-[#FAF7F2] px-6 py-4 border-b border-[#EDE8DF]">
            <h3 className="font-bold text-[#3D2B1F] uppercase tracking-wide text-sm">Informasi Perkawinan</h3>
          </div>
          <div className="p-6 grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
            {application.preferredWeddingDate && (
              <div><span className="block text-xs text-[#A89880] uppercase">Preferensi Tanggal Pemberkatan</span> <span className="font-medium text-[#3D2B1F]">{formatWeddingDateIndo(application.preferredWeddingDate as string)}</span></div>
            )}
            {application.preferredWeddingTime && (
              <div><span className="block text-xs text-[#A89880] uppercase">Preferensi Jam</span> <span className="font-medium text-[#3D2B1F]">{application.preferredWeddingTime} WIB</span></div>
            )}
            {application.ceremonyType && (
              <div><span className="block text-xs text-[#A89880] uppercase">Jenis Perayaan</span> <span className="font-medium text-[#3D2B1F]">{application.ceremonyType}</span></div>
            )}
            {application.postMarriageAddress && (
              <div><span className="block text-xs text-[#A89880] uppercase">Alamat Sesudah Perkawinan</span> <span className="font-medium text-[#3D2B1F]">{application.postMarriageAddress}</span></div>
            )}
            <div><span className="block text-xs text-[#A89880] uppercase">Saksi 1</span> <span className="font-medium text-[#3D2B1F]">{application.witness1Name || "—"}</span></div>
            <div><span className="block text-xs text-[#A89880] uppercase">Saksi 2</span> <span className="font-medium text-[#3D2B1F]">{application.witness2Name || "—"}</span></div>
          </div>
          {(application.couplePhoto || application.groomPhoto) && (
            <div className="px-6 pb-6">
              <span className="block text-xs text-[#A89880] uppercase mb-2">Foto Pasangan</span>
              <a href={(application.couplePhoto || application.groomPhoto) as string} target="_blank" rel="noreferrer">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={(application.couplePhoto || application.groomPhoto) as string} alt="Foto Pasangan" className="max-w-xs rounded-lg border border-[#DDD8D0] shadow-sm" />
              </a>
              <a href={(application.couplePhoto || application.groomPhoto) as string} download className="text-xs text-[#2D6A4F] hover:underline mt-1 block">⬇ Download</a>
            </div>
          )}
        </div>

        {/* Kartu Dokumen */}
        <div className="bg-white rounded-xl border border-[#DDD8D0] shadow-sm overflow-hidden">
          <div className="bg-[#FAF7F2] px-6 py-4 border-b border-[#EDE8DF] flex flex-wrap gap-2 justify-between items-center">
            <h3 className="font-bold text-[#3D2B1F] uppercase tracking-wide text-sm">Dokumen Persyaratan</h3>
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-[#2D6A4F] bg-[#D8F3DC] px-2.5 py-1 rounded">
                {docStats.receivedRequired} / {docStats.totalRequired} Wajib
              </span>
              {docStats.totalOptional > 0 && (
                <span className="text-xs font-bold text-[#6B5744] bg-[#F5F0E8] border border-[#DDD8D0] px-2.5 py-1 rounded">
                  {docStats.receivedOptional} / {docStats.totalOptional} Opsional
                </span>
              )}
            </div>
          </div>
          <div className="p-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {localDocs.map((doc) => (
                <button
                  key={doc.id}
                  onClick={() => handleToggleDoc(doc.id, doc.isReceived ?? false)}
                  className={`flex items-start justify-between gap-2 p-3 rounded border transition-colors text-left ${
                    doc.isReceived
                      ? "bg-[#D8F3DC]/30 border-[#2D6A4F]/30 hover:bg-[#D8F3DC]/50"
                      : "bg-[#F5F0E8] border-[#DDD8D0] hover:bg-[#EDE8DF]"
                  }`}
                >
                  <div className="min-w-0">
                    <span className={`block text-sm font-medium ${doc.isReceived ? "text-[#2D6A4F]" : "text-[#6B6560]"}`}>
                      {doc.documentName}
                    </span>
                    <span
                      className={`inline-block mt-1 px-1.5 py-0.5 rounded text-[10px] font-bold uppercase ${
                        doc.isOptional
                          ? "bg-white text-[#9C8B7A] border border-[#DDD8D0]"
                          : "bg-[#FDF3D0] text-[#9A7A0A] border border-[#E8D070]"
                      }`}
                    >
                      {doc.isOptional ? "Opsional" : "Wajib"}
                    </span>
                    {doc.note && (
                      <span className="block mt-1 text-[11px] italic text-[#6B5744]">{doc.note}</span>
                    )}
                  </div>
                  {doc.isReceived ? (
                    <Check size={18} className="text-[#2D6A4F] flex-shrink-0 mt-0.5" />
                  ) : (
                    <X size={18} className="text-[#A89880] flex-shrink-0 mt-0.5" />
                  )}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Kolom Kanan: Aksi & Riwayat */}
      <div className="lg:col-span-1 space-y-6">
        {currentStage === STAGE_STATUS.PENDING_REREGISTRATION && (
          <div className="bg-[#FFF8E1] rounded-xl border border-[#E8D070] shadow-sm overflow-hidden p-6 text-center">
            <h3 className="text-xs font-bold text-[#9A7A0A] uppercase tracking-wider mb-2">Persetujuan Daftar Ulang</h3>
            <p className="text-[#3D2B1F] text-sm mb-6">
              Pasangan ini telah mengajukan pendaftaran ulang. Setujui untuk mengarsipkan pendaftaran ini dan membuat formulir baru di Tahap 1.
            </p>
            <button
              disabled={loading}
              onClick={() => setShowApproveReregModal(true)}
              className="w-full flex items-center justify-center gap-2 px-4 py-3 bg-[#B8960C] text-white font-bold rounded-md hover:bg-[#9A7A00] transition-colors shadow-sm disabled:opacity-50 disabled:cursor-not-allowed mb-3"
            >
              <Check size={18} />
              Terima &amp; Buat Formulir Baru
            </button>
          </div>
        )}

        <div className="bg-white rounded-xl border border-[#DDD8D0] shadow-sm overflow-hidden p-6 text-center">
          <h3 className="text-xs font-bold text-[#6B6560] uppercase tracking-wider mb-2">Manajemen Tahap</h3>
          <div className="text-[#3D2B1F] text-sm mb-6">
            Tahap saat ini:
            <div className="mt-1 font-bold">
              {currentStage === STAGE_STATUS.CANCELED ? (
                <span className="text-red-600">DIBATALKAN</span>
              ) : (
                <span className="text-[#B8960C]">{getStageLabel(currentStage)}</span>
              )}
            </div>
          </div>

          {isStage3PendingDocs && (
            <div className="mb-3 px-3 py-2 bg-red-50 border border-red-200 rounded-md text-xs text-red-600 font-bold text-center">
              ⚠ Validasi semua dokumen wajib terlebih dahulu sebelum naik ke Tahap 4.
            </div>
          )}

          {isMissingStage6Requirements && (
            <div className="mb-3 px-3 py-2 bg-red-50 border border-red-200 rounded-md text-xs text-red-600 font-bold text-center">
              ⚠ Penugasan Romo dan Tanggal Pemberkatan harus ditentukan sebelum masuk ke Tahap 6.
            </div>
          )}

          <button
            disabled={
              loading ||
              currentStage >= MAX_STAGE ||
              isCanceled ||
              isStage3PendingDocs ||
              isMissingStage6Requirements
            }
            onClick={() => setShowAdvanceModal(true)}
            className="w-full flex items-center justify-center gap-2 px-4 py-3 bg-[#B8960C] text-white font-bold rounded-md hover:bg-[#9A7A00] transition-colors shadow-sm disabled:opacity-50 disabled:cursor-not-allowed mb-3"
          >
            <ArrowUpCircle size={18} />
            {currentStage >= MAX_STAGE && !isCanceled
              ? "Tahap Terakhir Tercapai"
              : `Naikkan ke Tahap ${Math.min(MAX_STAGE, currentStage + 1)}`}
          </button>

          {!isCanceled && currentStage > 1 && currentStage <= MAX_STAGE && (
            <button
              disabled={loading || isCanceled}
              onClick={() => setShowRollbackModal(true)}
              className="w-full flex items-center justify-center gap-2 px-4 py-3 bg-white border border-[#DDD8D0] text-[#6B6560] font-bold rounded-md hover:bg-[#FAF7F2] transition-colors shadow-sm disabled:opacity-50 disabled:cursor-not-allowed mb-3"
            >
              <ArrowDownCircle size={18} />
              Kembalikan ke Tahap {currentStage - 1}
            </button>
          )}

          <button
            disabled={loading || isCanceled}
            onClick={() => setShowCancelModal(true)}
            className="w-full flex items-center justify-center gap-2 px-4 py-3 bg-white border border-[#C0392B] text-[#C0392B] font-bold rounded-md hover:bg-[#FDECEA] transition-colors shadow-sm disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Trash2 size={18} />
            Batalkan Pendaftaran
          </button>
        </div>

        {/* Penugasan Romo */}
        <div className="bg-white rounded-xl border border-[#DDD8D0] shadow-sm overflow-hidden p-6">
          <h3 className="text-xs font-bold text-[#6B6560] uppercase tracking-wider mb-3 flex items-center gap-2">
            <UserCheck size={14} /> Penugasan Romo
          </h3>
          {application.priestId && (
            <div className="mb-3 px-3 py-2 bg-[#FFF8E1] rounded-md border border-[#B8960C]/20">
              <p className="text-[10px] font-bold text-[#A89880] uppercase tracking-wider mb-0.5">Ditugaskan</p>
              <p className="font-bold text-[#3D2B1F] text-sm">
                {priests.find((p) => p.id === application.priestId)?.name || "Romo Ditugaskan"}
              </p>
            </div>
          )}
          {priests.length === 0 ? (
            <p className="text-xs text-[#A89880]">Belum ada imam terdaftar di sistem.</p>
          ) : (
            <div className="space-y-3">
              <Select
                value={selectedPriest || "unassigned"}
                onValueChange={(val: string | null) => val && setSelectedPriest(val === "unassigned" ? "" : val)}
                disabled={loadingPriest || isCanceled}
              >
                <SelectTrigger className="w-full bg-white h-10 border-[#DDD8D0] focus:ring-[#B8960C]">
                  <SelectValue>
                    {selectedPriest
                      ? priests.find((p) => p.id === selectedPriest)?.name || "— Belum Ditugaskan —"
                      : "— Belum Ditugaskan —"}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="unassigned">— Belum Ditugaskan —</SelectItem>
                  {priests.map((p) => (
                    <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <button
                onClick={handleAssignPriest}
                disabled={loadingPriest || isCanceled}
                className="w-full flex items-center justify-center gap-2 px-4 py-2 bg-[#3D2B1F] text-white font-bold text-sm rounded-md hover:bg-[#2C1F14] transition-colors disabled:opacity-50"
              >
                <UserCheck size={15} />
                {loadingPriest ? "Menyimpan..." : "Simpan Penugasan"}
              </button>
            </div>
          )}
        </div>

        {/* Jadwal & Lokasi Pemberkatan */}
        <div className="bg-white rounded-xl border border-[#DDD8D0] shadow-sm overflow-hidden p-6">
          <h3 className="text-xs font-bold text-[#6B6560] uppercase tracking-wider mb-3 flex items-center gap-2">
            <CalendarDays size={14} /> Jadwal Pemberkatan
          </h3>
          {application.weddingDate && (
            <div className="mb-3 px-3 py-2 bg-[#FFF8E1] rounded-md border border-[#B8960C]/20">
              <p className="text-[10px] font-bold text-[#A89880] uppercase tracking-wider mb-0.5">Terjadwal</p>
              <p className="font-bold text-[#3D2B1F] text-sm">
                {formatWeddingDateIndoWithWeekday(application.weddingDate as string)}
                {(application.weddingDate as string).includes("T") && (
                  <span className="text-[#B8960C] ml-1">
                    · {formatWeddingTimeIndo(null, application.weddingDate as string)}
                  </span>
                )}
              </p>
              <p className="text-xs text-[#6B5744] mt-1 flex items-center gap-1">
                <MapPin size={12} /> {(application.weddingLocation as string) || DEFAULT_WEDDING_LOCATION}
              </p>
            </div>
          )}
          <div className="space-y-2.5">
            <div>
              <label className="block text-[10px] font-bold text-[#6B6560] uppercase tracking-wider mb-1">Tanggal</label>
              <Popover>
                <PopoverTrigger
                  disabled={isCanceled}
                  className={cn(
                    "flex items-center w-full justify-start text-left font-normal bg-white border border-[#DDD8D0] h-10 px-3 rounded-md text-sm outline-none focus:border-[#B8960C]",
                    !dateObj && "text-muted-foreground"
                  )}
                >
                  <CalendarIcon className="mr-2 h-4 w-4" />
                  {dateObj ? format(dateObj, "PPP", { locale: localeId }) : <span>Pilih Tanggal</span>}
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0 z-50" align="start">
                  <Calendar mode="single" selected={dateObj} onSelect={setDateObj} />
                </PopoverContent>
              </Popover>
            </div>
            <div>
              <label className="block text-[10px] font-bold text-[#6B6560] uppercase tracking-wider mb-1">Jam (opsional)</label>
              <input
                type="time"
                value={ceremonyTime}
                onChange={(e) => setCeremonyTime(e.target.value)}
                disabled={isCanceled}
                className="w-full h-10 px-3 border border-[#DDD8D0] rounded-md text-sm focus:border-[#B8960C] outline-none disabled:opacity-50 bg-white"
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold text-[#6B6560] uppercase tracking-wider mb-1">Lokasi Pemberkatan</label>
              <input
                type="text"
                value={weddingLocation}
                onChange={(e) => setWeddingLocation(e.target.value)}
                placeholder={DEFAULT_WEDDING_LOCATION}
                disabled={isCanceled}
                className="w-full h-10 px-3 border border-[#DDD8D0] rounded-md text-sm focus:border-[#B8960C] outline-none disabled:opacity-50 bg-white"
              />
            </div>
            <button
              onClick={handleSetCeremony}
              disabled={loadingCeremony || !ceremonyDate || isCanceled}
              className="w-full flex items-center justify-center gap-2 px-4 py-2 bg-[#2D6A4F] text-white font-bold text-sm rounded-md hover:bg-[#1D4A35] transition-colors disabled:opacity-50"
            >
              <CalendarDays size={15} />
              {loadingCeremony ? "Menyimpan..." : "Simpan Jadwal"}
            </button>
            <button
              onClick={handleToggleHide}
              disabled={loadingHide || isCanceled}
              className={`w-full flex items-center justify-center gap-2 px-4 py-2 rounded-md text-xs font-bold border transition-colors disabled:opacity-50 ${
                hideFromAnnouncement
                  ? "bg-[#FAEDED] text-[#8B3A3A] border-[#E8AAAA] hover:bg-[#F5DADA]"
                  : "bg-[#FAF7F2] text-[#6B5744] border-[#DDD8D0] hover:bg-[#EDE8DF]"
              }`}
            >
              {hideFromAnnouncement ? <EyeOff size={14} /> : <Eye size={14} />}
              {loadingHide
                ? "Memproses..."
                : hideFromAnnouncement
                ? "Disembunyikan dari Pengumuman Publik"
                : "Tampil di Pengumuman Publik"}
            </button>
          </div>
        </div>

        {/* Pembayaran Administrasi */}
        <div className="bg-white rounded-xl border border-[#DDD8D0] shadow-sm overflow-hidden p-6">
          <h3 className="text-xs font-bold text-[#6B6560] uppercase tracking-wider mb-3 flex items-center gap-2">
            <CreditCard size={14} /> Pembayaran Administrasi
          </h3>
          {application.paidAt && (
            <p className="text-xs text-[#2D6A4F] font-semibold mb-2">
              Lunas pada: {new Date(application.paidAt as string).toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Pontianak" })}
            </p>
          )}
          <div className="space-y-2.5">
            <Select
              value={paymentStatus}
              onValueChange={(val: string | null) => val && setPaymentStatus(val)}
              disabled={loadingPayment || isCanceled}
            >
              <SelectTrigger className="w-full bg-white h-10 border-[#DDD8D0] focus:ring-[#B8960C]">
                <SelectValue>
                  {PAYMENT_STATUS_LABELS[paymentStatus] || paymentStatus}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="BELUM_DITAGIH">Belum Ditagih</SelectItem>
                <SelectItem value="MENUNGGU_PEMBAYARAN">Menunggu Pembayaran</SelectItem>
                <SelectItem value="LUNAS">Lunas</SelectItem>
              </SelectContent>
            </Select>
            <input
              type="text"
              value={paymentNote}
              onChange={(e) => setPaymentNote(e.target.value)}
              placeholder="Catatan pembayaran (opsional)"
              disabled={loadingPayment || isCanceled}
              className="w-full h-10 px-3 border border-[#DDD8D0] rounded-md text-sm focus:border-[#B8960C] outline-none disabled:opacity-50 bg-white"
            />
            <button
              onClick={handleUpdatePayment}
              disabled={loadingPayment || isCanceled}
              className="w-full flex items-center justify-center gap-2 px-4 py-2 bg-[#3D2B1F] text-white font-bold text-sm rounded-md hover:bg-[#2C1F14] transition-colors disabled:opacity-50"
            >
              <CreditCard size={15} />
              {loadingPayment ? "Menyimpan..." : "Simpan Status Pembayaran"}
            </button>
          </div>
        </div>

        {/* Pengambilan Surat Kawin */}
        <div className="bg-white rounded-xl border border-[#DDD8D0] shadow-sm overflow-hidden p-6">
          <h3 className="text-xs font-bold text-[#6B6560] uppercase tracking-wider mb-3 flex items-center gap-2">
            <Award size={14} /> Pengambilan Surat Kawin
          </h3>
          {application.certificatePickedUpAt && (
            <div className="mb-3 px-3 py-2 bg-[#EAF4ED] rounded-md border border-[#A8D5B4] text-xs text-[#2E6B41]">
              <p className="font-bold">Sudah Diambil</p>
              <p>Oleh: {application.certificatePickedUpBy || "—"}</p>
              <p>
                {new Date(application.certificatePickedUpAt as string).toLocaleDateString("id-ID", {
                  day: "numeric",
                  month: "long",
                  year: "numeric",
                  timeZone: "Asia/Pontianak",
                })}
              </p>
            </div>
          )}
          <div className="space-y-2.5">
            <input
              type="text"
              value={pickupBy}
              onChange={(e) => setPickupBy(e.target.value)}
              placeholder="Nama pengambil Surat Kawin"
              disabled={loadingPickup || isCanceled}
              className="w-full h-10 px-3 border border-[#DDD8D0] rounded-md text-sm focus:border-[#B8960C] outline-none disabled:opacity-50 bg-white"
            />
            <button
              onClick={() => handleRecordPickup(false)}
              disabled={loadingPickup || !pickupBy.trim() || isCanceled}
              className="w-full flex items-center justify-center gap-2 px-4 py-2 bg-[#2D6A4F] text-white font-bold text-sm rounded-md hover:bg-[#1D4A35] transition-colors disabled:opacity-50"
            >
              <Award size={15} />
              {loadingPickup ? "Menyimpan..." : "Catat Pengambilan"}
            </button>
            {application.certificatePickedUpAt && (
              <button
                onClick={() => handleRecordPickup(true)}
                disabled={loadingPickup || isCanceled}
                className="w-full px-4 py-1.5 text-xs font-bold text-[#8B3A3A] bg-[#FAEDED] border border-[#E8AAAA] rounded-md hover:bg-[#F5DADA] disabled:opacity-50"
              >
                Batalkan Catatan Pengambilan
              </button>
            )}
          </div>
        </div>

        {/* Kirim Catatan */}
        <div className="bg-white rounded-xl border border-[#DDD8D0] shadow-sm overflow-hidden p-6">
          <h3 className="text-xs font-bold text-[#6B6560] uppercase tracking-wider mb-4">Kirim Catatan ke Dasbor Pasangan</h3>
          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            disabled={loading}
            placeholder="Ketik pesan..."
            className="w-full h-24 p-3 border border-[#DDD8D0] rounded-md text-sm mb-3 focus:border-[#B8960C] focus:ring-1 focus:ring-[#B8960C] outline-none resize-none"
          />
          <button
            disabled={loading || !note.trim()}
            onClick={handleSendNote}
            className="w-full flex items-center justify-center gap-2 px-4 py-2 bg-white border-2 border-[#B8960C] text-[#B8960C] font-bold rounded-md hover:bg-[#FFF8E1] transition-colors disabled:opacity-50"
          >
            <Send size={16} />
            Kirim Catatan
          </button>
        </div>

        {/* Riwayat */}
        <div className="bg-white rounded-xl border border-[#DDD8D0] shadow-sm overflow-hidden">
          <div className="bg-[#FAF7F2] px-5 py-3 border-b border-[#EDE8DF]">
            <h3 className="font-bold text-[#3D2B1F] uppercase tracking-wide text-xs">Riwayat Pendaftaran</h3>
          </div>
          <div className="p-5 max-h-[300px] overflow-y-auto">
            <div className="space-y-4">
              {history.map((h, i) => (
                <div key={i} className="pb-4 border-b border-[#EDE8DF] last:border-0 last:pb-0">
                  <div className="flex justify-between items-start mb-1">
                    <span className="text-[10px] font-bold text-[#B8960C] uppercase tracking-wider">
                      {getStageLabel(h.stageNumber)}
                    </span>
                    <span className="text-[10px] text-[#A89880]">
                      {h.changedAt
                        ? new Date(h.changedAt).toLocaleDateString("id-ID", {
                            day: "numeric",
                            month: "short",
                            timeZone: "Asia/Pontianak",
                          })
                        : "-"}
                    </span>
                  </div>
                  <p className="text-xs text-[#3D2B1F]">{h.note}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Cancel Modal */}
      {showCancelModal && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4 backdrop-blur-sm">
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-md overflow-hidden animate-in fade-in zoom-in duration-200">
            <div className="bg-[#FDECEA] px-6 py-4 border-b border-[#C0392B]/20 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-full bg-[#C0392B]/10 flex items-center justify-center">
                  <Trash2 size={16} className="text-[#C0392B]" />
                </div>
                <h3 className="font-bold text-[#C0392B]">Konfirmasi Pembatalan</h3>
              </div>
              <button onClick={() => setShowCancelModal(false)} disabled={loading} className="text-[#9C8B7A] hover:text-[#3D2B1F]">
                <X size={18} />
              </button>
            </div>
            <div className="p-6">
              <p className="text-[#3D2B1F] text-sm mb-4">
                Tindakan ini akan menghentikan proses pendaftaran pernikahan pasangan ini secara permanen. Pengantin akan menerima notifikasi di dasbor mereka.
              </p>
              <label className="block mb-2 text-xs font-bold text-[#6B6560] uppercase tracking-wider">Alasan Pembatalan (Wajib)</label>
              <textarea
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                placeholder="Misal: Mempelai mengundurkan diri secara sepihak..."
                className="w-full h-24 p-3 border border-[#DDD8D0] rounded-md text-sm mb-6 focus:border-[#C0392B] focus:ring-1 focus:ring-[#C0392B] outline-none resize-none"
                autoFocus
              />
              <div className="flex gap-3 justify-end">
                <button onClick={() => setShowCancelModal(false)} disabled={loading} className="px-4 py-2 bg-white border border-[#DDD8D0] text-[#6B6560] font-bold rounded-md hover:bg-[#FAF7F2]">
                  Kembali
                </button>
                <button
                  onClick={handleCancelApplication}
                  disabled={loading || !cancelReason.trim()}
                  className="px-4 py-2 bg-[#C0392B] text-white font-bold rounded-md hover:bg-[#A93226] shadow-sm disabled:opacity-50 flex items-center gap-2"
                >
                  {loading ? <Loader2 size={15} className="animate-spin" /> : <Trash2 size={15} />}
                  {loading ? "Memproses..." : "Ya, Batalkan Pendaftaran"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Advance Stage Modal */}
      {showAdvanceModal && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4 backdrop-blur-sm">
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-md overflow-hidden animate-in fade-in zoom-in duration-200">
            <div className="bg-[#FFF8E1] px-6 py-4 border-b border-[#F0E6D2] flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-full bg-[#B8960C]/10 flex items-center justify-center">
                  <ArrowUpCircle size={16} className="text-[#B8960C]" />
                </div>
                <h3 className="font-bold text-[#3D2B1F]">Konfirmasi Naikkan Tahap</h3>
              </div>
              <button onClick={() => setShowAdvanceModal(false)} disabled={advanceLoading} className="text-[#9C8B7A] hover:text-[#3D2B1F]">
                <X size={18} />
              </button>
            </div>
            <div className="p-6">
              <p className="text-[#3D2B1F] text-sm mb-2">
                Yakin ingin menaikkan tahap dari <strong>Tahap {currentStage} ({STAGE_NAMES[currentStage - 1]})</strong> ke{" "}
                <strong>Tahap {Math.min(MAX_STAGE, currentStage + 1)} ({STAGE_NAMES[Math.min(MAX_STAGE - 1, currentStage)]})</strong>?
              </p>
              <p className="text-[#6B6560] text-sm mb-6">
                Pasangan akan menerima notifikasi mengenai perubahan tahap ini di dasbor mereka.
              </p>
              <div className="flex gap-3 justify-end">
                <button onClick={() => setShowAdvanceModal(false)} disabled={advanceLoading} className="px-4 py-2 bg-white border border-[#DDD8D0] text-[#6B6560] font-bold rounded-md hover:bg-[#FAF7F2]">
                  Batal
                </button>
                <button
                  onClick={handleAdvanceStage}
                  disabled={advanceLoading}
                  className="px-4 py-2 bg-[#B8960C] text-white font-bold rounded-md hover:bg-[#9A7A00] shadow-sm disabled:opacity-50 flex items-center gap-2"
                >
                  {advanceLoading ? <Loader2 size={15} className="animate-spin" /> : <ArrowUpCircle size={15} />}
                  {advanceLoading ? "Memproses..." : "Ya, Naikkan Tahap"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Rollback Stage Modal */}
      {showRollbackModal && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4 backdrop-blur-sm">
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-md overflow-hidden animate-in fade-in zoom-in duration-200">
            <div className="bg-[#FAF7F2] px-6 py-4 border-b border-[#EDE8DF] flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-full bg-[#3D2B1F]/10 flex items-center justify-center">
                  <ArrowDownCircle size={16} className="text-[#3D2B1F]" />
                </div>
                <h3 className="font-bold text-[#3D2B1F]">Konfirmasi Kembalikan Tahap</h3>
              </div>
              <button onClick={() => setShowRollbackModal(false)} disabled={rollbackLoading} className="text-[#9C8B7A] hover:text-[#3D2B1F]">
                <X size={18} />
              </button>
            </div>
            <div className="p-6">
              <p className="text-[#3D2B1F] text-sm mb-4">
                Anda akan mengembalikan pendaftaran ini dari <strong>Tahap {currentStage}</strong> ke{" "}
                <strong>Tahap {currentStage - 1} ({STAGE_NAMES[currentStage - 2]})</strong>.
              </p>
              <label className="block mb-2 text-xs font-bold text-[#6B6560] uppercase tracking-wider">Alasan Pengembalian (Wajib)</label>
              <textarea
                value={rollbackReason}
                onChange={(e) => setRollbackReason(e.target.value)}
                placeholder="Misal: Dokumen baptis belum lengkap..."
                className="w-full h-24 p-3 border border-[#DDD8D0] rounded-md text-sm mb-6 focus:border-[#3D2B1F] focus:ring-1 focus:ring-[#3D2B1F] outline-none resize-none"
                autoFocus
              />
              <div className="flex gap-3 justify-end">
                <button onClick={() => setShowRollbackModal(false)} disabled={rollbackLoading} className="px-4 py-2 bg-white border border-[#DDD8D0] text-[#6B6560] font-bold rounded-md hover:bg-[#FAF7F2]">
                  Batal
                </button>
                <button
                  onClick={handleRollbackStage}
                  disabled={rollbackLoading || !rollbackReason.trim()}
                  className="px-4 py-2 bg-[#3D2B1F] text-white font-bold rounded-md hover:bg-[#2C1F14] shadow-sm disabled:opacity-50 flex items-center gap-2"
                >
                  {rollbackLoading ? <Loader2 size={15} className="animate-spin" /> : <ArrowDownCircle size={15} />}
                  {rollbackLoading ? "Memproses..." : "Ya, Kembalikan Tahap"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Approve Reregistration Modal */}
      {showApproveReregModal && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4 backdrop-blur-sm">
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-md overflow-hidden animate-in fade-in zoom-in duration-200">
            <div className="bg-[#FFF8E1] px-6 py-4 border-b border-[#F0E6D2] flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-full bg-[#B8960C]/10 flex items-center justify-center">
                  <AlertTriangle size={16} className="text-[#B8960C]" />
                </div>
                <h3 className="font-bold text-[#3D2B1F]">Konfirmasi Daftar Ulang</h3>
              </div>
              <button onClick={() => setShowApproveReregModal(false)} disabled={approveReregLoading} className="text-[#9C8B7A] hover:text-[#3D2B1F]">
                <X size={18} />
              </button>
            </div>
            <div className="p-6">
              <p className="text-[#3D2B1F] text-sm mb-2">Terima pengajuan daftar ulang untuk pasangan ini?</p>
              <p className="text-[#6B6560] text-sm mb-6">
                Tindakan ini akan mengarsipkan pendaftaran saat ini dan membuat <strong>formulir pendaftaran baru di Tahap 1</strong>. Pasangan akan mendapat notifikasi untuk melengkapi dokumen dari awal.
              </p>
              <div className="flex gap-3 justify-end">
                <button onClick={() => setShowApproveReregModal(false)} disabled={approveReregLoading} className="px-4 py-2 bg-white border border-[#DDD8D0] text-[#6B6560] font-bold rounded-md hover:bg-[#FAF7F2]">
                  Batal
                </button>
                <button
                  onClick={handleApproveReregistration}
                  disabled={approveReregLoading}
                  className="px-4 py-2 bg-[#B8960C] text-white font-bold rounded-md hover:bg-[#9A7A00] shadow-sm disabled:opacity-50 flex items-center gap-2"
                >
                  {approveReregLoading ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} />}
                  {approveReregLoading ? "Memproses..." : "Ya, Terima & Buat Baru"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* RIWAYAT PENDAFTARAN SEBELUMNYA (span penuh 3 kolom) */}
      {previousApp && (
        <div className="lg:col-span-3 mt-2 bg-blue-50 border border-blue-200 rounded-xl overflow-hidden">
          <div className="bg-blue-100 px-6 py-4 border-b border-blue-200 flex items-center gap-3">
            <History size={18} className="text-blue-700" />
            <h3 className="font-bold text-blue-800 uppercase tracking-wide text-sm">
              Riwayat Pendaftaran Sebelumnya
            </h3>
            <span className="ml-auto text-[10px] font-bold bg-blue-200 text-blue-800 px-2 py-0.5 rounded-full uppercase tracking-wider">
              Daftar Ulang
            </span>
          </div>
          <div className="p-6">
            <p className="text-sm text-blue-700 mb-4">
              Pasangan ini pernah memiliki pendaftaran sebelumnya yang dibatalkan.
            </p>
            <div className="bg-white border border-blue-100 rounded-lg overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-blue-50 text-blue-600 text-xs uppercase tracking-wider">
                  <tr>
                    <th className="px-4 py-3 text-left font-semibold">No. Registrasi Lama</th>
                    <th className="px-4 py-3 text-left font-semibold">Tgl. Daftar</th>
                    <th className="px-4 py-3 text-left font-semibold">Tgl. Dibatalkan</th>
                    <th className="px-4 py-3 text-left font-semibold">Alasan Pembatalan</th>
                    <th className="px-4 py-3 text-left font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody>
                  <tr className="border-t border-blue-50">
                    <td className="px-4 py-4 font-bold text-[#B8960C]">{previousApp.regNum ?? "—"}</td>
                    <td className="px-4 py-4 text-[#6B6560]">
                      {previousApp.createdAt
                        ? new Date(previousApp.createdAt).toLocaleDateString("id-ID", {
                            day: "numeric",
                            month: "long",
                            year: "numeric",
                            timeZone: "Asia/Pontianak",
                          })
                        : "—"}
                    </td>
                    <td className="px-4 py-4 text-[#6B6560]">
                      {previousApp.canceledAt
                        ? new Date(previousApp.canceledAt).toLocaleDateString("id-ID", {
                            day: "numeric",
                            month: "long",
                            year: "numeric",
                            timeZone: "Asia/Pontianak",
                          })
                        : "—"}
                    </td>
                    <td className="px-4 py-4 text-[#3D2B1F] italic max-w-xs">
                      &ldquo;{previousApp.cancelReason ?? "Tidak ada keterangan"}&rdquo;
                    </td>
                    <td className="px-4 py-4">
                      <span className="inline-flex px-2 py-1 bg-[#FDECEA] text-[#C0392B] text-[10px] font-bold uppercase rounded-full border border-red-200">
                        DIBATALKAN
                      </span>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}