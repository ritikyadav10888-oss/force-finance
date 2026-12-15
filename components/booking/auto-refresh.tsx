"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/**
 * Re-fetches the current server-rendered page on an interval and whenever the tab
 * regains focus, so a schedule left open shows bookings made from other devices.
 */
export function AutoRefresh({ intervalMs = 20_000 }: { intervalMs?: number }) {
    const router = useRouter();

    useEffect(() => {
        const refreshIfVisible = () => {
            if (document.visibilityState === "visible") {
                router.refresh();
            }
        };

        const timer = setInterval(refreshIfVisible, intervalMs);
        window.addEventListener("focus", refreshIfVisible);
        document.addEventListener("visibilitychange", refreshIfVisible);

        return () => {
            clearInterval(timer);
            window.removeEventListener("focus", refreshIfVisible);
            document.removeEventListener("visibilitychange", refreshIfVisible);
        };
    }, [intervalMs, router]);

    return null;
}
