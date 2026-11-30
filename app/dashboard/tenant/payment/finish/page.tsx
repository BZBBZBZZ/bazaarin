"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
// Sesuaikan path/nama file ini dengan file "Browser side of Midtrans Snap" milikmu
import { fetchPaymentStatus, type PaymentStatusInfo } from "@/app/lib/payments-client";

type View = "checking" | "paid" | "pending" | "failed" | "error";

const PAID = ["settlement", "capture"];
const FAILED = ["deny", "cancel", "expire", "failure"];

function resolveView(info: PaymentStatusInfo): View {
    const ms = (info.midtransStatus || "").toLowerCase();
    if (info.paidAt || PAID.includes(ms)) return "paid";
    if (FAILED.includes(ms)) return "failed";
    return "pending";
}

function FinishContent() {
    const params = useSearchParams();
    const orderId = params.get("order_id") || "";
    const token = params.get("token") || undefined; // hanya untuk pesanan tamu (visitor)
    const [view, setView] = useState<View>(orderId ? "checking" : "error");
    const [info, setInfo] = useState<PaymentStatusInfo | null>(null);

    useEffect(() => {
        if (!orderId) return;
        let cancelled = false;
        let tries = 0;

        const poll = async () => {
            try {
                const data = await fetchPaymentStatus(orderId, token);
                if (cancelled) return;
                setInfo(data);
                const next = resolveView(data);
                setView(next);
                // Webhook bisa terlambat beberapa detik: cek ulang selama masih pending
                if (next === "pending" && ++tries < 10) timer = window.setTimeout(poll, 3000);
            } catch {
                if (!cancelled) setView("error");
            }
        };

        let timer = window.setTimeout(poll, 0);
        return () => {
            cancelled = true;
            window.clearTimeout(timer);
        };
    }, [orderId, token]);

    const content: Record<View, { title: string; text: string }> = {
        checking: { title: "Memeriksa pembayaran...", text: "Mohon tunggu sebentar." },
        paid: { title: "Pembayaran berhasil", text: "Booth kamu sudah dikonfirmasi." },
        pending: {
            title: "Menunggu konfirmasi pembayaran",
            text: "Pembayaran belum terkonfirmasi. Halaman ini diperbarui otomatis, atau cek lagi di Pesanan & Booth.",
        },
        failed: { title: "Pembayaran gagal atau kedaluwarsa", text: "Silakan pilih booth dan coba bayar lagi." },
        error: { title: "Status tidak dapat dimuat", text: "Cek menu Pesanan & Booth untuk melihat status terbaru." },
    };
    const { title, text } = content[view];

    return (
        <div className="max-w-md mx-auto py-20 px-4 text-center">
            <h1 className="page-header-title mb-2">{title}</h1>
            <p className="text-sm text-muted-foreground mb-2">{text}</p>
            {info && (
                <p className="text-xs text-muted-foreground mb-6">
                    Order: {info.orderId} · Rp {info.amount.toLocaleString("id-ID")}
                </p>
            )}
            <Link href="/dashboard/tenant/bookings" className="btn btn-primary btn-sm">
                Lihat Pesanan & Booth
            </Link>
        </div>
    );
}

export default function PaymentFinishPage() {
    return (
        <Suspense fallback={<p className="py-20 text-center text-sm">Memuat...</p>}>
            <FinishContent />
        </Suspense>
    );
}