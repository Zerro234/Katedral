"use client";

import { useState, useMemo, useEffect } from "react";
import {
  Plus,
  Pencil,
  Trash2,
  Eye,
  EyeOff,
  X,
  Search,
  CalendarDays,
  Clock,
  MapPin,
  Church,
  AlertTriangle,
  Loader2,
  Megaphone,
} from "lucide-react";
import { toast } from "sonner";
import {
  DEFAULT_WEDDING_LOCATION,
  buildNameDateKeys,
  formatWeddingDateIndo,
  formatWeddingParishesPlain,
  formatWeddingTimeIndo,
  getRevealDateKey,
  getWeddingStage,
  normalizeRegNum,
  type ManualWeddingAnnouncement,
  type Stage5Reference,
} from "@/lib/wedding-utils";

interface ManualAnnouncementsClientProps {
  initialItems: ManualWeddingAnnouncement[];
  stage5Refs: Stage5Reference[];
  todayKey: string;
}

type FormState = {
  id: string | null;
  groomName: string;
  brideName: string;
  groomParish: string;
  brideParish: string;
  weddingDate: string;
  preferredWeddingTime: string;
  location: string;
  linkedRegistrationNumber: string;
  isPublished: boolean;
};

const EMPTY_FORM: FormState = {
  id: null,
  groomName: "",
  brideName: "",
  groomParish: "",
  brideParish: "",
  weddingDate: "",
  preferredWeddingTime: "10:00",
  location: "",
  linkedRegistrationNumber: "",
  isPublished: true,
};

export default function ManualAnnouncementsClient({
  initialItems,
  stage5Refs,
  todayKey,
}: ManualAnnouncementsClientProps) {
  const [items, setItems] = useState<ManualWeddingAnnouncement[]>(initialItems);
  const [search, setSearch] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    if (!modalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !saving) setModalOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [modalOpen, saving]);

  const { stage5RegSet, stage5NameDateSet } = useMemo(() => {
    const regSet = new Set<string>();
    const nameDateSet = new Set<string>();
    for (const ref of stage5Refs) {
      const reg = normalizeRegNum(ref.regNum);
      if (reg) regSet.add(reg);
      for (const k of buildNameDateKeys(ref.groom, ref.bride, ref.dateKey)) {
        nameDateSet.add(k);
      }
    }
    return { stage5RegSet: regSet, stage5NameDateSet: nameDateSet };
  }, [stage5Refs]);

  const checkDuplicate = (
    groomName: string,
    brideName: string,
    weddingDate: string,
    linkedReg: string | null
  ): boolean => {
    const reg = normalizeRegNum(linkedReg);
    if (reg && stage5RegSet.has(reg)) return true;
    const keys = buildNameDateKeys(groomName, brideName, weddingDate);
    return keys.some((k) => stage5NameDateSet.has(k));
  };

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    const sorted = [...items].sort((a, b) =>
      b.weddingDate.localeCompare(a.weddingDate)
    );
    if (!q) return sorted;
    return sorted.filter(
      (item) =>
        item.groomName.toLowerCase().includes(q) ||
        item.brideName.toLowerCase().includes(q) ||
        (item.groomParish ?? "").toLowerCase().includes(q) ||
        (item.brideParish ?? "").toLowerCase().includes(q) ||
        item.location.toLowerCase().includes(q) ||
        (item.linkedRegistrationNumber ?? "").toLowerCase().includes(q)
    );
  }, [items, search]);

  const openCreateModal = () => {
    setForm(EMPTY_FORM);
    setModalOpen(true);
  };

  const openEditModal = (item: ManualWeddingAnnouncement) => {
    setForm({
      id: item.id,
      groomName: item.groomName,
      brideName: item.brideName,
      groomParish: item.groomParish ?? "",
      brideParish: item.brideParish ?? "",
      weddingDate: item.weddingDate,
      preferredWeddingTime: item.preferredWeddingTime ?? "10:00",
      location:
        item.location === DEFAULT_WEDDING_LOCATION ? "" : item.location,
      linkedRegistrationNumber: item.linkedRegistrationNumber ?? "",
      isPublished: item.isPublished,
    });
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.groomName.trim() || !form.brideName.trim() || !form.weddingDate) {
      toast.error("Nama kedua mempelai dan tanggal pemberkatan wajib diisi.");
      return;
    }

    setSaving(true);
    try {
      const isEdit = Boolean(form.id);
      const res = await fetch("/api/admin/pengumuman-pernikahan", {
        method: isEdit ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(isEdit ? { id: form.id } : {}),
          groomName: form.groomName,
          brideName: form.brideName,
          groomParish: form.groomParish,
          brideParish: form.brideParish,
          weddingDate: form.weddingDate,
          preferredWeddingTime: form.preferredWeddingTime,
          location: form.location,
          linkedRegistrationNumber: form.linkedRegistrationNumber,
          isPublished: form.isPublished,
        }),
      });
      const data = (await res.json()) as {
        success?: boolean;
        item?: ManualWeddingAnnouncement | null;
        error?: string;
      };

      if (!res.ok || !data.success || !data.item) {
        toast.error(data.error || "Gagal menyimpan pengumuman.");
        return;
      }

      if (isEdit) {
        setItems((prev) =>
          prev.map((row) => (row.id === data.item!.id ? data.item! : row))
        );
        toast.success("Pengumuman manual berhasil diperbarui.");
      } else {
        setItems((prev) => [data.item!, ...prev]);
        toast.success("Pengumuman manual berhasil ditambahkan.");
      }

      setModalOpen(false);
    } catch {
      toast.error("Terjadi kesalahan koneksi saat menyimpan.");
    } finally {
      setSaving(false);
    }
  };

  const handleTogglePublished = async (item: ManualWeddingAnnouncement) => {
    setBusyId(item.id);
    try {
      const res = await fetch("/api/admin/pengumuman-pernikahan", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: item.id,
          action: "TOGGLE_PUBLISHED",
          isPublished: !item.isPublished,
        }),
      });
      const data = (await res.json()) as {
        success?: boolean;
        item?: ManualWeddingAnnouncement | null;
        error?: string;
      };
      if (!res.ok || !data.success || !data.item) {
        toast.error(data.error || "Gagal mengubah status pengumuman.");
        return;
      }
      setItems((prev) =>
        prev.map((row) => (row.id === data.item!.id ? data.item! : row))
      );
      toast.success(
        data.item.isPublished
          ? "Pengumuman diaktifkan untuk publik (mengikuti jadwal H-30)."
          : "Pengumuman disembunyikan dari publik."
      );
    } catch {
      toast.error("Terjadi kesalahan koneksi.");
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (item: ManualWeddingAnnouncement) => {
    const ok = window.confirm(
      `Hapus pengumuman manual untuk ${item.groomName} & ${item.brideName}?`
    );
    if (!ok) return;

    setBusyId(item.id);
    try {
      const res = await fetch(
        `/api/admin/pengumuman-pernikahan?id=${encodeURIComponent(item.id)}`,
        { method: "DELETE" }
      );
      const data = (await res.json()) as { success?: boolean; error?: string };
      if (!res.ok || !data.success) {
        toast.error(data.error || "Gagal menghapus pengumuman.");
        return;
      }
      setItems((prev) => prev.filter((row) => row.id !== item.id));
      toast.success("Pengumuman manual dihapus.");
    } catch {
      toast.error("Terjadi kesalahan koneksi.");
    } finally {
      setBusyId(null);
    }
  };

  const renderStatusBadge = (item: ManualWeddingAnnouncement) => {
    if (!item.isPublished) {
      return (
        <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-semibold bg-[#F5F0E8] text-[#6B5744] border border-[#DDD8D0]">
          Disembunyikan
        </span>
      );
    }

    if (
      checkDuplicate(
        item.groomName,
        item.brideName,
        item.weddingDate,
        item.linkedRegistrationNumber
      )
    ) {
      return (
        <div className="space-y-1">
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-[#FFF8E1] text-[#7C6206] border border-[#E8D595]">
            <AlertTriangle size={12} /> Tertutup Data Otomatis
          </span>
          <p className="text-[11px] text-[#9C8B7A]">
            Pasangan sudah Tahap 5 (anti-duplikat aktif)
          </p>
        </div>
      );
    }

    const stage = getWeddingStage(item.weddingDate, todayKey);
    if (stage === "UPCOMING_HIDDEN") {
      const revealKey = getRevealDateKey(item.weddingDate);
      return (
        <div className="space-y-1">
          <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-semibold bg-[#F5F0E8] text-[#6B5744] border border-[#E8E0D0]">
            Menunggu H-30
          </span>
          {revealKey && (
            <p className="text-[11px] text-[#9C8B7A]">
              Tayang {formatWeddingDateIndo(revealKey, "short")}
            </p>
          )}
        </div>
      );
    }
    if (stage === "FIRST") {
      return (
        <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-semibold bg-[#FAF4E0] text-[#7C6206] border border-[#E5D399]">
          Pengumuman Pertama
        </span>
      );
    }
    if (stage === "SECOND") {
      return (
        <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-semibold bg-[#FDF3D0] text-[#6E5400] border border-[#DFC066]">
          Pengumuman Kedua
        </span>
      );
    }
    if (stage === "THIRD") {
      return (
        <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-semibold bg-[#FAEDED] text-[#8B3A3A] border border-[#E5C1C1]">
          Pengumuman Ketiga
        </span>
      );
    }
    if (stage === "WEDDING_DAY") {
      return (
        <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-semibold bg-[#2C1F14] text-[#FAF7F2]">
          Hari Pemberkatan
        </span>
      );
    }
    return (
      <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-semibold bg-[#F4F2EE] text-[#9C8B7A] border border-[#E8E0D0]">
        Telah Berlangsung
      </span>
    );
  };

  const formStage = form.weddingDate
    ? getWeddingStage(form.weddingDate, todayKey)
    : null;
  const formRevealKey = form.weddingDate
    ? getRevealDateKey(form.weddingDate)
    : null;
  const formIsDuplicate =
    Boolean(form.weddingDate) &&
    checkDuplicate(
      form.groomName,
      form.brideName,
      form.weddingDate,
      form.linkedRegistrationNumber || null
    );

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="bg-white rounded-xl border border-[#E8E0D0] shadow-sm p-4 flex flex-col sm:flex-row gap-3 sm:items-center sm:justify-between">
        <div className="relative flex-1 max-w-md">
          <Search
            size={16}
            className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#9C8B7A]"
          />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama, asal paroki, lokasi, atau no. registrasi..."
            className="w-full pl-10 pr-4 py-2.5 rounded-lg border border-[#E8E0D0] bg-[#FAF7F2] text-sm text-[#2C1F14] placeholder:text-[#9C8B7A] focus:outline-none focus:border-[#B8960C]"
          />
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#B8960C] text-white text-sm font-semibold hover:bg-[#9A7A00] transition-colors shadow-sm cursor-pointer"
        >
          <Plus size={16} />
          Tambah Pengumuman Manual
        </button>
      </div>

      {/* Info Banner */}
      <div className="bg-[#FAF7F2] border border-[#E8E0D0] rounded-xl px-4 py-3 text-[13px] text-[#6B5744] flex items-start gap-2.5">
        <Megaphone size={16} className="text-[#B8960C] shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          Data manual tampil berdampingan dengan pasangan Tahap 5 otomatis di
          Beranda mulai <strong>H-30</strong> (16 hari Pertama, 7 hari Kedua, dan 7 hari Ketiga).
          Jika pasangan yang sama nanti dikonfirmasi Tahap 5 lewat sistem, data
          otomatis diprioritaskan agar tidak tampil ganda.
        </p>
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border border-[#E8E0D0] shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-[#F5F0E8] text-[#6B5744] text-[11px] uppercase tracking-wider border-b border-[#E8E0D0]">
              <tr>
                <th className="px-5 py-3.5 font-bold">Mempelai</th>
                <th className="px-5 py-3.5 font-bold">Jadwal &amp; Lokasi</th>
                <th className="px-5 py-3.5 font-bold">Status Beranda</th>
                <th className="px-5 py-3.5 font-bold text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EDE8DF]">
              {filteredItems.map((item) => {
                const parishLine = formatWeddingParishesPlain(
                  item.groomParish,
                  item.brideParish
                );
                return (
                  <tr
                    key={item.id}
                    className="hover:bg-[#FAF7F2] transition-colors"
                  >
                    <td className="px-5 py-4 align-top">
                      <p
                        className="text-[17px] font-bold text-[#2C1F14] leading-snug"
                        style={{ fontFamily: "var(--font-cormorant)" }}
                      >
                        {item.groomName} &amp; {item.brideName}
                      </p>
                      {parishLine && (
                        <p className="flex items-start gap-1.5 text-[12px] text-[#6B5744] mt-1">
                          <Church
                            size={12}
                            className="text-[#B8960C] shrink-0 mt-0.5"
                          />
                          <span>{parishLine}</span>
                        </p>
                      )}
                      <p className="text-[11px] text-[#9C8B7A] mt-1 font-mono">
                        {item.linkedRegistrationNumber
                          ? `Ref: ${item.linkedRegistrationNumber}`
                          : "Manual (tanpa no. registrasi)"}
                      </p>
                    </td>
                    <td className="px-5 py-4 align-top text-[13px] text-[#6B5744] space-y-1 whitespace-nowrap">
                      <div className="flex items-center gap-1.5">
                        <CalendarDays size={13} className="text-[#B8960C]" />
                        <span>{formatWeddingDateIndo(item.weddingDate)}</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Clock size={13} className="text-[#B8960C]" />
                        <span>
                          {formatWeddingTimeIndo(item.preferredWeddingTime)}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <MapPin size={13} className="text-[#B8960C]" />
                        <span className="truncate max-w-[220px]">
                          {item.location}
                        </span>
                      </div>
                    </td>
                    <td className="px-5 py-4 align-top">
                      {renderStatusBadge(item)}
                    </td>
                    <td className="px-5 py-4 align-top">
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          disabled={busyId === item.id}
                          onClick={() => handleTogglePublished(item)}
                          className="p-2 rounded-lg border border-[#E8E0D0] text-[#6B5744] hover:bg-[#F5F0E8] hover:text-[#2C1F14] disabled:opacity-50 transition-colors cursor-pointer"
                          title={
                            item.isPublished
                              ? "Sembunyikan dari publik"
                              : "Tampilkan ke publik"
                          }
                          aria-label={
                            item.isPublished
                              ? "Sembunyikan dari publik"
                              : "Tampilkan ke publik"
                          }
                        >
                          {item.isPublished ? (
                            <EyeOff size={15} />
                          ) : (
                            <Eye size={15} />
                          )}
                        </button>
                        <button
                          type="button"
                          disabled={busyId === item.id}
                          onClick={() => openEditModal(item)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#B8960C] text-[#B8960C] text-xs font-semibold hover:bg-[#FFF8E1] disabled:opacity-50 transition-colors cursor-pointer"
                        >
                          <Pencil size={13} /> Edit
                        </button>
                        <button
                          type="button"
                          disabled={busyId === item.id}
                          onClick={() => handleDelete(item)}
                          className="p-2 rounded-lg border border-[#E5C1C1] text-[#8B3A3A] hover:bg-[#FAEDED] disabled:opacity-50 transition-colors cursor-pointer"
                          title="Hapus pengumuman"
                          aria-label="Hapus pengumuman"
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
              {filteredItems.length === 0 && (
                <tr>
                  <td
                    colSpan={4}
                    className="px-6 py-14 text-center text-[#9C8B7A] text-sm"
                  >
                    {search.trim()
                      ? "Tidak ada pengumuman manual yang cocok dengan pencarian."
                      : "Belum ada pengumuman perkawinan manual. Klik \"Tambah Pengumuman Manual\" untuk menambahkan."}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal Form */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#2C1F14]/55 backdrop-blur-sm"
          onClick={() => {
            if (!saving) setModalOpen(false);
          }}
        >
          <div
            className="w-full max-w-lg bg-white rounded-2xl border border-[#E8E0D0] shadow-2xl overflow-hidden max-h-[90vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 bg-[#FAF7F2] border-b border-[#E8E0D0] flex items-center justify-between">
              <div>
                <h2
                  className="text-2xl font-bold text-[#2C1F14]"
                  style={{ fontFamily: "var(--font-cormorant)" }}
                >
                  {form.id
                    ? "Edit Pengumuman Manual"
                    : "Tambah Pengumuman Manual"}
                </h2>
                <p className="text-xs text-[#9C8B7A] mt-0.5">
                  Khusus pengumuman perkawinan di halaman Beranda.
                </p>
              </div>
              <button
                type="button"
                disabled={saving}
                onClick={() => setModalOpen(false)}
                className="p-2 rounded-lg text-[#6B5744] hover:bg-[#EDE8DF] cursor-pointer"
                aria-label="Tutup"
              >
                <X size={18} />
              </button>
            </div>

            <form
              onSubmit={handleSubmit}
              className="p-6 space-y-4 overflow-y-auto"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-[#6B5744] mb-1.5">
                    Mempelai Pria <span className="text-[#8B3A3A]">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={120}
                    value={form.groomName}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, groomName: e.target.value }))
                    }
                    placeholder="Nama lengkap pria"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-[#DDD8D0] text-sm text-[#2C1F14] focus:outline-none focus:border-[#B8960C]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-[#6B5744] mb-1.5">
                    Mempelai Wanita <span className="text-[#8B3A3A]">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={120}
                    value={form.brideName}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, brideName: e.target.value }))
                    }
                    placeholder="Nama lengkap wanita"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-[#DDD8D0] text-sm text-[#2C1F14] focus:outline-none focus:border-[#B8960C]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-[#6B5744] mb-1.5">
                    Asal Paroki Pria{" "}
                    <span className="font-normal normal-case text-[#9C8B7A]">
                      (opsional)
                    </span>
                  </label>
                  <input
                    type="text"
                    maxLength={140}
                    value={form.groomParish}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        groomParish: e.target.value,
                      }))
                    }
                    placeholder="cth: Paroki Katedral St. Yosef"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-[#DDD8D0] text-sm text-[#2C1F14] focus:outline-none focus:border-[#B8960C]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-[#6B5744] mb-1.5">
                    Asal Paroki Wanita{" "}
                    <span className="font-normal normal-case text-[#9C8B7A]">
                      (opsional)
                    </span>
                  </label>
                  <input
                    type="text"
                    maxLength={140}
                    value={form.brideParish}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        brideParish: e.target.value,
                      }))
                    }
                    placeholder="cth: Paroki Stella Maris"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-[#DDD8D0] text-sm text-[#2C1F14] focus:outline-none focus:border-[#B8960C]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-[#6B5744] mb-1.5">
                    Tanggal Pemberkatan{" "}
                    <span className="text-[#8B3A3A]">*</span>
                  </label>
                  <input
                    type="date"
                    required
                    value={form.weddingDate}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        weddingDate: e.target.value,
                      }))
                    }
                    className="w-full px-3.5 py-2.5 rounded-lg border border-[#DDD8D0] text-sm text-[#2C1F14] focus:outline-none focus:border-[#B8960C]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-[#6B5744] mb-1.5">
                    Jam Pemberkatan (WIB)
                  </label>
                  <input
                    type="time"
                    value={form.preferredWeddingTime}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        preferredWeddingTime: e.target.value,
                      }))
                    }
                    className="w-full px-3.5 py-2.5 rounded-lg border border-[#DDD8D0] text-sm text-[#2C1F14] focus:outline-none focus:border-[#B8960C]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-[#6B5744] mb-1.5">
                  Lokasi Pemberkatan{" "}
                  <span className="font-normal normal-case text-[#9C8B7A]">
                    (opsional)
                  </span>
                </label>
                <input
                  type="text"
                  maxLength={160}
                  value={form.location}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, location: e.target.value }))
                  }
                  placeholder={`Default: ${DEFAULT_WEDDING_LOCATION}`}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-[#DDD8D0] text-sm text-[#2C1F14] focus:outline-none focus:border-[#B8960C]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-[#6B5744] mb-1.5">
                  No. Registrasi Terkait{" "}
                  <span className="font-normal normal-case text-[#9C8B7A]">
                    (opsional, anti-duplikat)
                  </span>
                </label>
                <input
                  type="text"
                  maxLength={60}
                  value={form.linkedRegistrationNumber}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      linkedRegistrationNumber: e.target.value,
                    }))
                  }
                  placeholder="cth: KP-2026-0001"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-[#DDD8D0] text-sm font-mono text-[#2C1F14] focus:outline-none focus:border-[#B8960C]"
                />
              </div>

              <label className="flex items-start gap-3 p-3.5 rounded-xl bg-[#FAF7F2] border border-[#E8E0D0] cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.isPublished}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      isPublished: e.target.checked,
                    }))
                  }
                  className="mt-0.5 h-4 w-4 accent-[#B8960C]"
                />
                <span className="text-xs text-[#6B5744] leading-relaxed">
                  <strong className="text-[#2C1F14] block">
                    Tampilkan ke publik (otomatis mulai H-30)
                  </strong>
                  Hapus centang jika ingin menyimpan sebagai draf atau
                  menurunkan sementara pengumuman.
                </span>
              </label>

              {formStage && form.isPublished && (
                <div className="px-3.5 py-2.5 rounded-lg bg-[#F5F0E8] border border-[#E8E0D0] text-xs text-[#3D2B1F]">
                  {formStage === "UPCOMING_HIDDEN" && formRevealKey && (
                    <>
                      Pratinjau status: <strong>Menunggu H-30</strong> — akan
                      otomatis tampil di Beranda mulai{" "}
                      <strong>{formatWeddingDateIndo(formRevealKey)}</strong>.
                    </>
                  )}
                  {formStage === "FIRST" && (
                    <>
                      Pratinjau status: langsung tampil di grup{" "}
                      <strong>PENGUMUMAN PERTAMA</strong>.
                    </>
                  )}
                  {formStage === "SECOND" && (
                    <>
                      Pratinjau status: langsung tampil di grup{" "}
                      <strong>PENGUMUMAN KEDUA</strong>.
                    </>
                  )}
                  {formStage === "THIRD" && (
                    <>
                      Pratinjau status: langsung tampil di grup{" "}
                      <strong>PENGUMUMAN KETIGA</strong>.
                    </>
                  )}
                  {formStage === "WEDDING_DAY" && (
                    <>
                      Pratinjau status: langsung tampil di grup{" "}
                      <strong>HARI PEMBERKATAN</strong>.
                    </>
                  )}
                  {formStage === "PAST" && (
                    <>
                      Pratinjau status: tanggal sudah lewat (hanya muncul saat
                      dicari di kolom pencarian).
                    </>
                  )}
                </div>
              )}

              {formIsDuplicate && (
                <div className="px-3.5 py-2.5 rounded-lg bg-[#FFF8E1] border border-[#E8D595] text-xs text-[#7C6206] flex items-start gap-2">
                  <AlertTriangle size={14} className="shrink-0 mt-0.5" />
                  <span>
                    Pasangan ini cocok dengan data <strong>Tahap 5</strong>{" "}
                    otomatis. Data otomatis akan diprioritaskan di Beranda agar
                    tidak tampil ganda.
                  </span>
                </div>
              )}

              <p className="text-[11px] text-[#9C8B7A] leading-relaxed">
                Pastikan jadwal dan izin publikasi telah diverifikasi oleh
                Pastor Paroki sebelum diaktifkan.
              </p>

              <div className="flex items-center justify-end gap-3 pt-2 border-t border-[#EDE8DF]">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-[#DDD8D0] text-sm font-medium text-[#6B5744] hover:bg-[#FAF7F2] cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-2 px-5 py-2 rounded-lg bg-[#B8960C] text-white text-sm font-semibold hover:bg-[#9A7A00] disabled:opacity-60 transition-colors cursor-pointer"
                >
                  {saving && <Loader2 size={14} className="animate-spin" />}
                  {form.id ? "Simpan Perubahan" : "Tambahkan"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
