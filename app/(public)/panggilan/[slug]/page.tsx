import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { and, eq } from "drizzle-orm";
import {
  ArrowLeft,
  Compass,
  ExternalLink,
  Globe,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  User,
} from "lucide-react";
import { db } from "@/lib/db";
import { contents } from "@/lib/db/schema";
import { NewsPhotoGallery } from "@/components/berita/NewsPhotoGallery";
import { BeritaShareButton } from "@/components/berita/BeritaShareButton";
import {
  VOCATION_BANNER_PATH,
  VOCATION_TYPE,
  extractPlainText,
  hasAnyContact,
  normalizeTelHref,
  normalizeWebsiteUrl,
  normalizeWhatsAppUrl,
  parseVocationRow,
  sanitizeVocationHtml,
} from "@/lib/panggilan-utils";

export const dynamic = "force-dynamic";

async function getPublishedVocationBySlug(slug: string) {
  const rows = await db
    .select({
      id: contents.id,
      type: contents.type,
      title: contents.title,
      slug: contents.slug,
      body: contents.body,
      imageUrl: contents.imageUrl,
      imageCaption: contents.imageCaption,
      author: contents.author,
      location: contents.location,
      isPublished: contents.isPublished,
      createdAt: contents.createdAt,
      updatedAt: contents.updatedAt,
    })
    .from(contents)
    .where(
      and(
        eq(contents.slug, slug),
        eq(contents.type, VOCATION_TYPE),
        eq(contents.isPublished, true)
      )
    )
    .limit(1);

  if (rows.length === 0) return null;
  return parseVocationRow(rows[0]);
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const item = await getPublishedVocationBySlug(slug);

  if (!item) {
    return { title: "Profil Panggilan Tidak Ditemukan" };
  }

  const description =
    item.summary || extractPlainText(item.html, 155) || `Informasi panggilan ${item.title}`;

  let ogImageUrl =
    item.imageUrl || "https://www.katedralpontianak.com/bg-katedral.jpg";
  if (ogImageUrl.startsWith("data:image")) {
    ogImageUrl = "https://www.katedralpontianak.com/bg-katedral.jpg";
  } else if (!ogImageUrl.startsWith("http")) {
    const slash = ogImageUrl.startsWith("/") ? "" : "/";
    ogImageUrl = `https://www.katedralpontianak.com${slash}${ogImageUrl}`;
  }
  ogImageUrl = ogImageUrl.replace(/ /g, "%20");

  return {
    title: `${item.title} | Portal Panggilan Katedral Santo Yosef`,
    description,
    openGraph: {
      title: item.title,
      description,
      url: `https://www.katedralpontianak.com/panggilan/${slug}`,
      siteName: "Katedral Santo Yosef Pontianak",
      images: [{ url: ogImageUrl, width: 1200, height: 630, alt: item.title }],
      type: "article",
    },
    twitter: {
      card: "summary_large_image",
      title: item.title,
      description,
      images: [ogImageUrl],
    },
  };
}

export default async function PortalPanggilanDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const item = await getPublishedVocationBySlug(slug);
  if (!item) notFound();

  const safeHtml = sanitizeVocationHtml(item.html);
  const waHref = normalizeWhatsAppUrl(item.contact.whatsapp, item.title);
  const telHref = normalizeTelHref(item.contact.phone);
  const websiteHref = normalizeWebsiteUrl(item.contact.website);
  const showContactCard = hasAnyContact(item.contact);

  return (
    <div className="min-h-screen bg-[#FAF7F2] pt-[72px]">
      {/* Header latar kontras gelap */}
      <div className="relative h-52 md:h-64 w-full overflow-hidden bg-[#2C1F14]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={VOCATION_BANNER_PATH}
          alt=""
          className="h-full w-full object-cover object-center opacity-35"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#2C1F14] via-[#2C1F14]/60 to-[#2C1F14]/40" />
      </div>

      {/* Kartu Konten Utama */}
      <div className="relative z-20 mx-auto -mt-28 max-w-5xl px-4 pb-20 sm:px-6 lg:px-8">
        <article className="overflow-hidden rounded-2xl border border-[#E8E0D0] bg-white shadow-[0_8px_30px_rgba(44,31,20,0.08)]">
          <div className="p-6 md:p-12">
            <Link
              prefetch={false}
              href="/panggilan"
              className="mb-8 inline-flex items-center gap-2 text-sm font-bold text-[#B8960C] hover:underline"
            >
              <ArrowLeft size={16} /> Kembali ke Portal Panggilan
            </Link>

            <div className="mb-4 flex flex-wrap items-center gap-3">
              {item.category ? (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#D4AF37]/40 bg-[#2C1F14] px-3.5 py-1 text-[10px] font-bold uppercase tracking-[0.16em] text-[#F4E3A5]">
                  <Compass size={12} />
                  {item.category}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FDF3D0] px-3.5 py-1 text-[10px] font-bold uppercase tracking-[0.16em] text-[#8A6D08]">
                  <Compass size={12} />
                  Portal Panggilan
                </span>
              )}
            </div>

            <h1
              className="text-3xl font-bold leading-tight text-[#2C1F14] md:text-5xl"
              style={{ fontFamily: "var(--font-cormorant)" }}
            >
              {item.title}
            </h1>

            {item.summary && (
              <p className="mt-4 max-w-3xl text-[15.5px] leading-relaxed text-[#6B5744]">
                {item.summary}
              </p>
            )}

            {/* Foto Sampul */}
            {item.imageUrl && (
              <figure className="mt-8 mb-10">
                <div className="relative aspect-[4/3] max-h-[500px] w-full overflow-hidden rounded-2xl border border-[#EDE8DF] bg-[#F5F0E8] shadow-sm">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={item.imageUrl}
                    alt={item.title}
                    className="h-full w-full object-cover object-top"
                  />
                </div>
                {item.imageCaption && (
                  <figcaption className="mt-3 text-left text-sm italic leading-relaxed text-[#6B5744]">
                    {item.imageCaption}
                  </figcaption>
                )}
              </figure>
            )}

            {/* Isi Artikel Bebas (Rich Text ala Berita) */}
            {safeHtml && (
              <div
                className="prose prose-stone max-w-none text-[#4A3728] prose-p:leading-relaxed prose-p:mb-5 prose-a:text-[#B8960C] prose-a:font-semibold prose-headings:font-bold prose-headings:text-[#2C1F14] prose-h2:mt-8 prose-h2:mb-3 prose-h3:mt-6 prose-h3:mb-2 prose-strong:text-[#2C1F14] prose-li:mb-1.5 [&_.ql-align-center]:text-center [&_.ql-align-right]:text-right [&_.ql-align-justify]:text-justify [&_.ql-indent-1]:pl-6 [&_.ql-indent-2]:pl-12 [&_img]:mx-auto [&_img]:my-6 [&_img]:rounded-xl [&_img]:border [&_img]:border-[#EDE8DF] [&_blockquote]:border-l-4 [&_blockquote]:border-[#B8960C] [&_blockquote]:bg-[#FAF7F2] [&_blockquote]:py-2 [&_blockquote]:pl-4 [&_blockquote]:pr-3 [&_blockquote]:italic [&_blockquote]:text-[#5C4938]"
                dangerouslySetInnerHTML={{ __html: safeHtml }}
              />
            )}

            {/* Galeri Foto Tambahan (Reuse NewsPhotoGallery + Lightbox) */}
            {item.images.length > 0 && (
              <NewsPhotoGallery images={item.images} title={item.title} />
            )}

            {/* ── Blok Kontak Panggilan (Kontras Gelap di Bawah) ── */}
            {showContactCard && (
              <section className="mt-12 overflow-hidden rounded-2xl border border-[#B8960C]/40 bg-[#2C1F14] text-[#FAF7F2] shadow-md">
                <div className="p-6 md:p-8">
                  <p className="text-[10px] font-bold uppercase tracking-[0.24em] text-[#E6C86E]">
                    Kontak yang Dapat Dihubungi
                  </p>
                  <h2
                    className="mt-1.5 text-2xl font-bold text-[#FAF7F2] md:text-3xl"
                    style={{ fontFamily: "var(--font-cormorant)" }}
                  >
                    Informasi &amp; Pendampingan Panggilan
                  </h2>

                  <div className="mt-6 grid grid-cols-1 gap-5 md:grid-cols-2">
                    {(item.contact.name || item.contact.role) && (
                      <div className="flex items-start gap-3">
                        <span className="mt-0.5 flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full bg-[#B8960C]/20 text-[#E6C86E]">
                          <User size={16} />
                        </span>
                        <div>
                          <p className="text-[10px] font-bold uppercase tracking-wider text-[#C7B8A3]">
                            Narahubung
                          </p>
                          {item.contact.name && (
                            <p className="text-sm font-semibold text-white">
                              {item.contact.name}
                            </p>
                          )}
                          {item.contact.role && (
                            <p className="text-xs text-[#E0D4C3]">{item.contact.role}</p>
                          )}
                        </div>
                      </div>
                    )}

                    {item.contact.address && (
                      <div className="flex items-start gap-3">
                        <span className="mt-0.5 flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full bg-[#B8960C]/20 text-[#E6C86E]">
                          <MapPin size={16} />
                        </span>
                        <div>
                          <p className="text-[10px] font-bold uppercase tracking-wider text-[#C7B8A3]">
                            Alamat / Rumah Bina
                          </p>
                          <p className="text-sm leading-relaxed text-[#F5EDE1]">
                            {item.contact.address}
                          </p>
                        </div>
                      </div>
                    )}

                    {item.contact.phone && (
                      <div className="flex items-start gap-3">
                        <span className="mt-0.5 flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full bg-[#B8960C]/20 text-[#E6C86E]">
                          <Phone size={16} />
                        </span>
                        <div>
                          <p className="text-[10px] font-bold uppercase tracking-wider text-[#C7B8A3]">
                            Telepon
                          </p>
                          <p className="text-sm font-medium text-white">
                            {item.contact.phone}
                          </p>
                        </div>
                      </div>
                    )}

                    {item.contact.email && (
                      <div className="flex items-start gap-3">
                        <span className="mt-0.5 flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full bg-[#B8960C]/20 text-[#E6C86E]">
                          <Mail size={16} />
                        </span>
                        <div>
                          <p className="text-[10px] font-bold uppercase tracking-wider text-[#C7B8A3]">
                            Email
                          </p>
                          <p className="break-all text-sm font-medium text-white">
                            {item.contact.email}
                          </p>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Tombol Aksi */}
                  {(waHref || telHref || item.contact.email || websiteHref) && (
                    <div className="mt-7 flex flex-wrap gap-3 border-t border-white/10 pt-6">
                      {waHref && (
                        <a
                          href={waHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-2 rounded-lg bg-[#B8960C] px-5 py-2.5 text-sm font-bold text-white transition-colors hover:bg-[#9A7A00]"
                        >
                          <MessageCircle size={16} />
                          Hubungi via WhatsApp
                        </a>
                      )}
                      {telHref && (
                        <a
                          href={telHref}
                          className="inline-flex items-center gap-2 rounded-lg border border-white/25 bg-white/5 px-4 py-2.5 text-sm font-semibold text-[#FAF7F2] transition-colors hover:bg-white/15"
                        >
                          <Phone size={15} />
                          Telepon
                        </a>
                      )}
                      {item.contact.email && (
                        <a
                          href={`mailto:${item.contact.email}`}
                          className="inline-flex items-center gap-2 rounded-lg border border-white/25 bg-white/5 px-4 py-2.5 text-sm font-semibold text-[#FAF7F2] transition-colors hover:bg-white/15"
                        >
                          <Mail size={15} />
                          Kirim Email
                        </a>
                      )}
                      {websiteHref && (
                        <a
                          href={websiteHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-2 rounded-lg border border-[#D4AF37]/50 bg-[#D4AF37]/10 px-4 py-2.5 text-sm font-semibold text-[#F4E3A5] transition-colors hover:bg-[#D4AF37]/20"
                        >
                          <Globe size={15} />
                          {item.contact.websiteLabel || "Kunjungi Tautan"}
                          <ExternalLink size={13} />
                        </a>
                      )}
                    </div>
                  )}
                </div>
              </section>
            )}

            {/* Footer & Bagikan */}
            <div className="mt-10 flex flex-wrap items-center justify-between gap-4 border-t border-[#EDE8DF] pt-7">
              <div className="text-sm font-medium text-[#A89880]">
                Dipublikasikan oleh:{" "}
                <strong className="text-[#2C1F14]">
                  {item.author || "Tim Panggilan Paroki"}
                </strong>
              </div>
              <BeritaShareButton title={item.title} />
            </div>
          </div>
        </article>
      </div>
    </div>
  );
}
