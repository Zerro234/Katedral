"use client";

import { useState, type ReactNode } from "react";
import { Users, Megaphone } from "lucide-react";
import ManualAnnouncementsClient from "./ManualAnnouncementsClient";
import type {
  ManualWeddingAnnouncement,
  Stage5Reference,
} from "@/lib/wedding-utils";

interface PernikahanTabsClientProps {
  onlineCount: number;
  onlineTable: ReactNode;
  manualItems: ManualWeddingAnnouncement[];
  stage5Refs: Stage5Reference[];
  todayKey: string;
  initialTab?: "online" | "manual";
}

export default function PernikahanTabsClient({
  onlineCount,
  onlineTable,
  manualItems,
  stage5Refs,
  todayKey,
  initialTab = "online",
}: PernikahanTabsClientProps) {
  const [activeTab, setActiveTab] = useState<"online" | "manual">(initialTab);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-2 border-b border-[#E8E0D0]">
        <button
          type="button"
          onClick={() => setActiveTab("online")}
          className={`inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold border-b-2 -mb-px transition-colors cursor-pointer ${
            activeTab === "online"
              ? "border-[#B8960C] text-[#2C1F14]"
              : "border-transparent text-[#9C8B7A] hover:text-[#6B5744]"
          }`}
        >
          <Users size={16} className={activeTab === "online" ? "text-[#B8960C]" : ""} />
          <span>Pendaftaran Online</span>
          <span className="px-2 py-0.5 rounded-full text-[11px] bg-[#F5F0E8] text-[#6B5744]">
            {onlineCount}
          </span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("manual")}
          className={`inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold border-b-2 -mb-px transition-colors cursor-pointer ${
            activeTab === "manual"
              ? "border-[#B8960C] text-[#2C1F14]"
              : "border-transparent text-[#9C8B7A] hover:text-[#6B5744]"
          }`}
        >
          <Megaphone
            size={16}
            className={activeTab === "manual" ? "text-[#B8960C]" : ""}
          />
          <span>Pengumuman Manual</span>
          <span className="px-2 py-0.5 rounded-full text-[11px] bg-[#F5F0E8] text-[#6B5744]">
            {manualItems.length}
          </span>
        </button>
      </div>

      {activeTab === "online" ? (
        onlineTable
      ) : (
        <ManualAnnouncementsClient
          initialItems={manualItems}
          stage5Refs={stage5Refs}
          todayKey={todayKey}
        />
      )}
    </div>
  );
}
