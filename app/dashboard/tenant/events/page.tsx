"use client";

import Link from "next/link";
import { useState, useEffect, useMemo } from "react";
import { EVENT_CATEGORY_OPTIONS } from "@/app/lib/event-categories";
import { listPublishedEvents, errorMessage } from "@/app/lib/db";
import { isUpcomingEvent } from "@/app/lib/tenant-events";
import Icon from "../../../components/Icon";
import CategoryPopover from "../../../components/CategoryPopover";

const EVENT_CATEGORIES = EVENT_CATEGORY_OPTIONS.map((category) => category.label);

type TenantEvent = {
  id: string;
  title: string;
  date: string;
  location: string;
  country?: string;
  province?: string;
  city?: string;
  category: string;
  categories: string[];
  categoryKeys?: string[];
  price: string;
  booths: number;
  boothsTotal?: number;
  boothsFilled?: number;
  image: string;
  scope: string;
  description?: string;
  highlights?: string[];
};

export default function TenantEventsPage() {
  const [eventsList, setEventsList] = useState<TenantEvent[]>([]);
  const [search, setSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("all");
  const [selectedLocation, setSelectedLocation] = useState("all");
  const [sortBy, setSortBy] = useState("default");
  const [onlyManyBooths, setOnlyManyBooths] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  // Published events that have not ended yet
  useEffect(() => {
    let cancelled = false;
    listPublishedEvents()
      .then((events) => {
        if (cancelled) return;
        setEventsList(
          events
            .filter((e) => isUpcomingEvent(e.date))
            .map((e) => ({
              id: e.id,
              title: e.title,
              date: e.date,
              location: [e.location, e.city, e.province, e.country].filter(Boolean).join(", "),
              country: e.country,
              province: e.province,
              city: e.city,
              category: e.category || "Umum",
              categories:
                e.categories && e.categories.length > 0
                  ? e.categories
                  : e.category
                    ? e.category.split(",").map((item) => item.trim())
                    : ["Umum"],
              categoryKeys: e.categoryKeys,
              price: e.priceRange?.split("–")[0]?.trim() || "",
              booths: Math.max(0, e.boothsTotal - e.boothsFilled),
              boothsTotal: e.boothsTotal,
              boothsFilled: e.boothsFilled,
              image: e.image,
              scope: e.country && e.country !== "Indonesia" ? "Internasional" : "Lokal",
              description: e.description,
              highlights: e.highlights,
            }))
        );
      })
      .catch((err) => {
        if (!cancelled) setLoadError(errorMessage(err, "Daftar event gagal dimuat."));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const locationOptions = useMemo(() => {
    return Array.from(
      new Set(eventsList.flatMap((event) => [event.country, event.province, event.city].filter(Boolean) as string[]))
    ).sort();
  }, [eventsList]);

  // Filter & Pengurutan
  const filteredEvents = useMemo(() => {
    return eventsList
      .filter((e) => {
        // 1. Search text
        const matchesSearch =
          e.title.toLowerCase().includes(search.toLowerCase()) ||
          e.location.toLowerCase().includes(search.toLowerCase());

        // 2. Dropdown Kategori
        const matchesCategory =
          selectedCategory === "all" ||
          e.categories?.some((category) => category.toLowerCase() === selectedCategory.toLowerCase()) ||
          e.category.toLowerCase() === selectedCategory.toLowerCase();

        // 3. Dropdown Lokasi
        const matchesLocation =
          selectedLocation === "all" ||
          (selectedLocation === "internasional"
            ? e.scope === "Internasional"
            : [e.location, e.country, e.province, e.city].some((val) =>
              val?.toLowerCase().includes(selectedLocation.toLowerCase())
            ));

        // 4. Banyak booth kosong
        const matchesBooths = !onlyManyBooths || e.booths >= 5;

        return matchesSearch && matchesCategory && matchesLocation && matchesBooths;
      })
      .sort((a, b) => {
        if (sortBy === "price") {
          const priceA = parseInt(a.price.replace(/\D/g, "")) || 0;
          const priceB = parseInt(b.price.replace(/\D/g, "")) || 0;
          return priceA - priceB;
        }
        return 0;
      });
  }, [eventsList, search, selectedCategory, selectedLocation, onlyManyBooths, sortBy]);

  return (
    <div className="animate-fade-in" id="tenant-events">
      {/* Header Info */}
      <div className="mb-6">
        <h1 className="page-header-title mb-1">Cari event</h1>
        <p className="text-sm text-muted-foreground">
          Temukan event yang sedang membuka booth dan pilih yang sesuai dengan kebutuhan brand kamu.
        </p>
      </div>

      {/* Quick Filters */}
      <div className="mb-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-muted-foreground mr-1">Filter:</span>

          <button
            type="button"
            onClick={() => setOnlyManyBooths(false)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer border ${!onlyManyBooths
                ? "bg-primary/20 text-primary-light border-primary/40 shadow-sm"
                : "bg-foreground/[0.04] text-muted-foreground hover:text-foreground border-border"
              }`}
          >
            Semua Event ({eventsList.length})
          </button>

          <button
            type="button"
            onClick={() => setOnlyManyBooths(true)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer border ${onlyManyBooths
                ? "bg-blue-500/20 text-info border-blue-500/40 shadow-sm"
                : "bg-foreground/[0.04] text-muted-foreground hover:text-foreground border-border"
              }`}
          >
            Banyak Booth Kosong
          </button>
        </div>
      </div>

      {/* Search & Location/Category Controls */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mb-6">
        <div className="relative lg:col-span-1">
          <svg
            className="absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none"
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
          >
            <circle cx="11" cy="11" r="8" />
            <line x1="21" y1="21" x2="16.65" y2="16.65" />
          </svg>
          <input
            type="text"
            className="input-base !pl-11 w-full"
            placeholder="Cari event atau venue..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <select
          className="input-base"
          value={selectedCategory}
          onChange={(e) => setSelectedCategory(e.target.value)}
        >
          <option value="all">Semua Kategori</option>
          {EVENT_CATEGORIES.map((category) => (
            <option key={category} value={category}>
              {category}
            </option>
          ))}
        </select>

        <select
          className="input-base"
          value={selectedLocation}
          onChange={(e) => setSelectedLocation(e.target.value)}
        >
          <option value="all">Semua Lokasi</option>
          <option value="internasional">Internasional (ASEAN)</option>
          {locationOptions.map((location) => (
            <option key={location} value={location}>
              {location}
            </option>
          ))}
        </select>

        <select
          className="input-base"
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value)}
        >
          <option value="default">Urutkan: Default</option>
          <option value="price">Urutkan: Harga Terendah</option>
        </select>
      </div>

      {/* List Event Cards */}
      {loadError ? (
        <div className="p-4 rounded-xl bg-error/10 border border-error/20 text-sm text-error" role="alert">{loadError}</div>
      ) : loading ? (
        <p className="py-12 text-center text-sm text-muted-foreground">Memuat event...</p>
      ) : eventsList.length === 0 ? (
        <div className="card-base p-12 text-center text-muted-foreground border border-dashed border-border rounded-2xl">
          <span className="text-4xl block mb-3"><Icon name="calendar" size={32} /></span>
          <p className="font-semibold text-foreground text-base mb-1">Belum ada event yang membuka booth</p>
          <p className="text-xs">Event yang diterbitkan organizer akan muncul di sini.</p>
        </div>
      ) : filteredEvents.length === 0 ? (
        <div className="card-base p-12 text-center text-muted-foreground border border-dashed border-border rounded-2xl">
          <span className="text-4xl block mb-3"><Icon name="search" size={32} /></span>
          <p className="font-semibold text-foreground text-base mb-1">Tidak ada event yang sesuai</p>
          <p className="text-xs mb-4">Coba sesuaikan kata kunci pencarian atau ubah filter di atas.</p>
          <button
            type="button"
            onClick={() => {
              setSearch("");
              setSelectedCategory("all");
              setSelectedLocation("all");
              setOnlyManyBooths(false);
            }}
            className="btn btn-secondary btn-sm"
          >
            Reset Semua Filter
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredEvents.map((event, i) => (
            <div
              key={event.id}
              className="card-base p-5 animate-fade-in"
              style={{ animationDelay: `${i * 60}ms` }}
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-start gap-4 flex-1 min-w-0">
                  <div className="mono-chip mono-chip--lg" aria-hidden="true">
                    {event.title.split(" ").filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase()}
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 mb-1.5">
                      <Link
                        href={`/events/${event.id}`}
                        className="font-bold text-base hover:text-primary-light transition truncate"
                      >
                        {event.title}
                      </Link>
                      <CategoryPopover categories={event.categories} category={event.category} label="Kategori" />
                      {event.scope === "Internasional" && (
                        <span className="badge badge-secondary text-[10px]">Internasional</span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                      <span>{event.date}</span>
                      <span>{event.location}</span>
                      <span>mulai {event.price}</span>
                      <span>{event.booths} booth tersedia</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-end pt-3 sm:pt-0 border-t sm:border-t-0 border-border">
                  <Link
                    href={`/events/${event.id}`}
                    className="btn btn-primary btn-sm text-xs py-2 px-4 shadow-sm"
                  >
                    Lihat Detail Event
                  </Link>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}