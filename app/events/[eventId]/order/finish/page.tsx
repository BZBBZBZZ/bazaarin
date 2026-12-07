"use client";

import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import Navbar from "@/app/components/Navbar";
import Icon, { type IconName } from "@/app/components/Icon";
import FreshOnNavigate from "@/app/components/FreshOnNavigate";
import { fetchPaymentStatus, type PaymentStatusInfo } from "@/app/lib/payments-client";
import { getOrder } from "@/app/lib/db";

type View = "checking" | "paid" | "pending" | "failed" | "error";

const MAX_TRIES = 15;
const POLL_MS = 3000;

const orderKey = (eventId: string) => `boothify_order_${eventId}`;

/** Cadangan kalau token tidak ikut di URL (misalnya redirect dari dashboard Midtrans). */
function readStoredOrder(eventId: string): { id: string; token: string } {
    try {
        const raw = localStorage.getItem(orderKey(eventId)) || "";
        if (!raw) return { id: "", token: "" };
        if (raw.startsWith("{")) {
            const parsed = JSON.parse(raw) as { id?: string; token?: string };
            return { id: parsed.id || "", token: parsed.token || "" };
        }
        return { id: raw, token: "" };
    } catch {
        return { id: "", token: "" };
    }
}

function resolveView(info: PaymentStatusInfo): View {
    if (info.status === "paid" || info.paidAt) return "paid";
    if (info.status === "failed" || info.status === "expired" || info.status === "cancelled" || info.status === "refunded") return "failed";
    return "pending";
}

const PAYMENT_TYPE_LABEL: Record<string, string> = {
    qris: "QRIS",
    gopay: "GoPay",
    shopeepay: "ShopeePay",
    credit_card: "Kartu kredit/debit",
    bank_transfer: "Transfer bank (VA)",
    echannel: "Mandiri Bill",
    cstore: "Minimarket",
    akulaku: "Akulaku",
};

const STATUS_LABEL: Record<string, string> = {
    paid: "Lunas",
    pending: "Menunggu pembayaran",
    failed: "Gagal",
    expired: "Kedaluwarsa",
    cancelled: "Dibatalkan",
    refunded: "Dikembalikan",
};

const TONES: Record<View, { box: string; icon: IconName }> = {
    checking: { box: "bg-primary/10 text-primary-light", icon: "clock" },
    paid: { box: "bg-emerald-500/15 text-emerald-700", icon: "check-circle" },
    pending: { box: "bg-amber-500/15 text-amber-700", icon: "clock" },
    failed: { box: "bg-error/10 text-error", icon: "x" },
    error: { box: "bg-foreground/[0.06] text-muted-foreground", icon: "x" },
};

function formatDateTime(value: string | null): string {
    if (!value) return "-";
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return "-";
    return d.toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short" });
}

function Spinner({ size = 28 }: { size?: number }) {
    return (
        <svg className="animate-spin" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <path d="M21 12a9 9 0 11-6.219-8.56" />
        </svg>
    );
}

function OrderFinishContent() {
    const params = useParams();
    const searchParams = useSearchParams();
    const eventId = (params?.eventId as string) || "";

    const [orderId, setOrderId] = useState("");
    const [token, setToken] = useState<string | undefined>(undefined);
    const [ready, setReady] = useState(false);

    const [view, setView] = useState<View>("checking");
    const [info, setInfo] = useState<PaymentStatusInfo | null>(null);
    const [items, setItems] = useState<{ name: string; qty: number }[]>([]);
    const [gaveUp, setGaveUp] = useState(false);
    const [round, setRound] = useState(0);
    const timerRef = useRef<number | null>(null);

    // Ambil order_id dan token dari URL, atau dari penyimpanan browser
    useEffect(() => {
        const fromUrlId = searchParams.get("order_id") || "";
        const fromUrlToken = searchParams.get("token") || "";
        const stored = readStoredOrder(eventId);
        const id = fromUrlId || stored.id;
        // Token tersimpan hanya dipakai kalau milik order yang sama
        const tk = fromUrlToken || (stored.id === id ? stored.token : "");
        setOrderId(id);
        setToken(tk || undefined);
        if (!id) setView("error");
        setReady(true);
    }, [searchParams, eventId]);

    const stop = useCallback(() => {
        if (timerRef.current !== null) {
            window.clearTimeout(timerRef.current);
            timerRef.current = null;
        }
    }, []);

    useEffect(() => {
        if (!ready || !orderId) return;
        let cancelled = false;
        let tries = 0;
        setGaveUp(false);

        const poll = async () => {
            try {
                const data = await fetchPaymentStatus(orderId, token);
                if (cancelled) return;
                setInfo(data);
                const next = resolveView(data);
                setView(next);

                if (next === "paid") {
                    // Rincian pesanan (opsional): kalau gagal dimuat, halaman tetap jalan
                    getOrder(orderId)
                        .then((found) => {
                            if (!cancelled && found?.items) setItems(found.items);
                        })
                        .catch(() => { });
                } else if (next === "pending") {
                    tries += 1;
                    if (tries < MAX_TRIES) timerRef.current = window.setTimeout(poll, POLL_MS);
                    else setGaveUp(true);
                }
            } catch {
                if (!cancelled) setView("error");
            }
        };

        timerRef.current = window.setTimeout(poll, 0);
        return () => {
            cancelled = true;
            stop();
        };
    }, [ready, orderId, token, round, stop]);

    const tone = TONES[view];

    const copy: Record<View, { title: string; text: string }> = {
        checking: { title: "Memeriksa pembayaran...", text: "Kami sedang menanyakan status pembayaran ke server. Mohon tunggu sebentar." },
        paid: {
            title: "Pembayaran Berhasil!",
            text: "Pesanan kamu sudah diteruskan ke tenant. Pantau status pesanan di halaman panduan event.",
        },
        pending: {
            title: "Menunggu konfirmasi pembayaran",
            text: gaveUp
                ? "Konfirmasi belum diterima. Jika kamu sudah membayar, tunggu beberapa saat lalu periksa lagi."
                : "Pembayaran belum terkonfirmasi. Halaman ini diperbarui otomatis.",
        },
        failed: {
            title: info?.status === "expired" ? "Waktu pembayaran habis" : "Pembayaran tidak berhasil",
            text: "Pesanan ini tidak dilanjutkan. Silakan buat pesanan baru dari menu tenant.",
        },
        error: {
            title: "Status tidak dapat dimuat",
            text: "Kami tidak menemukan pesanan ini di perangkat kamu. Buka kembali panduan event untuk melihat status pesanan terbaru.",
        },
    };
    const { title, text } = copy[view];

    const guideHref = `/events/${eventId}/guide`;

    return (
        <div className="min-h-screen bg-background text-foreground">
            <Navbar />
            <main className="max-w-lg mx-auto px-4 pt-28 pb-16">
                <div className="animate-fade-in-up" id="visitor-payment-finish">
                    <div className="card-base p-8 text-center">
                        <div className={`w-16 h-16 rounded-full mx-auto mb-5 flex items-center justify-center ${tone.box}`}>
                            {view === "checking" ? <Spinner /> : <Icon name={tone.icon} size={32} />}
                        </div>

                        <h1 className="page-header-title mb-2">{title}</h1>
                        <p className="text-sm text-muted-foreground leading-relaxed">{text}</p>

                        {view === "pending" && !gaveUp && (
                            <p className="mt-4 inline-flex items-center gap-2 text-xs text-muted-foreground" role="status">
                                <Spinner size={12} />
                                Memeriksa otomatis...
                            </p>
                        )}

                        {info && (
                            <div className="mt-6 p-4 rounded-xl bg-foreground/[0.03] border border-border text-left space-y-2.5 text-sm">
                                <div className="flex items-center justify-between gap-4">
                                    <span className="text-muted-foreground">Nomor pesanan</span>
                                    <span className="font-medium text-xs break-all text-right">#{info.orderId}</span>
                                </div>
                                <div className="flex items-center justify-between gap-4">
                                    <span className="text-muted-foreground">Status</span>
                                    <span className="font-medium">{STATUS_LABEL[info.status] || info.status}</span>
                                </div>
                                {info.paymentType && (
                                    <div className="flex items-center justify-between gap-4">
                                        <span className="text-muted-foreground">Metode</span>
                                        <span className="font-medium">{PAYMENT_TYPE_LABEL[info.paymentType] || info.paymentType}</span>
                                    </div>
                                )}
                                {info.paidAt && (
                                    <div className="flex items-center justify-between gap-4">
                                        <span className="text-muted-foreground">Dibayar pada</span>
                                        <span className="font-medium">{formatDateTime(info.paidAt)}</span>
                                    </div>
                                )}

                                {items.length > 0 && (
                                    <>
                                        <hr className="border-border" />
                                        <div className="space-y-1.5">
                                            {items.map((item) => (
                                                <div key={item.name} className="flex items-center justify-between gap-4 text-xs">
                                                    <span>{item.name}</span>
                                                    <span className="text-muted-foreground">x{item.qty}</span>
                                                </div>
                                            ))}
                                        </div>
                                    </>
                                )}

                                <hr className="border-border" />
                                <div className="flex items-center justify-between font-bold">
                                    <span>Total</span>
                                    <span className="gradient-text">Rp {info.amount.toLocaleString("id-ID")}</span>
                                </div>
                            </div>
                        )}

                        {view === "paid" && (
                            <p className="mt-4 text-xs text-muted-foreground leading-relaxed">
                                Simpan nomor pesanan di atas. Tunjukkan ke tenant saat mengambil pesanan.
                            </p>
                        )}

                        <div className="mt-6 flex flex-col gap-3">
                            {view === "paid" && (
                                <Link href={guideHref} className="btn btn-primary btn-lg" id="visitor-finish-track-btn">
                                    Pantau status pesanan
                                </Link>
                            )}

                            {view === "pending" && (
                                <>
                                    {gaveUp && (
                                        <button type="button" onClick={() => setRound((n) => n + 1)} className="btn btn-primary btn-lg" id="visitor-finish-recheck-btn">
                                            Periksa lagi
                                        </button>
                                    )}
                                    <Link href={guideHref} className="btn btn-secondary" id="visitor-finish-back-btn">
                                        Kembali ke panduan event
                                    </Link>
                                </>
                            )}

                            {view === "failed" && (
                                <Link href={guideHref} className="btn btn-primary btn-lg" id="visitor-finish-retry-btn">
                                    Buat pesanan baru
                                </Link>
                            )}

                            {(view === "error" || view === "checking") && (
                                <Link href={guideHref} className="btn btn-secondary" id="visitor-finish-back-btn">
                                    Kembali ke panduan event
                                </Link>
                            )}

                            {view === "paid" && (
                                <Link href="/events" className="btn btn-ghost text-xs">
                                    Lihat event lainnya
                                </Link>
                            )}
                        </div>
                    </div>
                </div>
            </main>
        </div>
    );
}

export default function VisitorOrderFinishPage() {
    return (
        <FreshOnNavigate>
            <Suspense fallback={<div className="min-h-screen flex items-center justify-center text-muted-foreground">Memuat...</div>}>
                <OrderFinishContent />
            </Suspense>
        </FreshOnNavigate>
    );
}