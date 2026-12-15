"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/**
 * Keeps a server-rendered page up to date with bookings made on other devices.
 *
 * Every few seconds (while the tab is visible) it asks /api/booking/changes for the
 * bookings change counter, and reloads the page data only when the counter moves: a new, edited, paid or deleted booking shows
 * up within seconds without reloading for nothing. A slower full refresh is kept as
 * a safety net.
 */
export function AutoRefresh({
    checkIntervalMs = 5_000,
    fullRefreshMs = 120_000,
}: {
    checkIntervalMs?: number;
    fullRefreshMs?: number;
}) {
    const router = useRouter();

    useEffect(() => {
        let lastVersion: string | null = null;
        let checking = false;
        let lastRefreshAt = Date.now();

        const refresh = () => {
            lastRefreshAt = Date.now();
            router.refresh();
        };

        const check = async () => {
            if (document.visibilityState !== "visible" || checking) {
                return;
            }

            checking = true;
            try {
                const response = await fetch("/api/booking/changes", { cache: "no-store" });
                if (!response.ok) {
                    return;
                }

                const result: unknown = await response.json();
                const version =
                    typeof result === "object" && result !== null && "version" in result && result.version !== null
                        ? String(result.version)
                        : null;

                if (version === null) {
                    return;
                }

                if (lastVersion !== null && version !== lastVersion) {
                    refresh();
                }

                lastVersion = version;
            } catch {
                // Offline or a network hiccup: try again on the next tick.
            } finally {
                checking = false;
            }
        };

        // Safety net: a full refresh now and then, even if the counter cannot be read.
        const fallback = () => {
            if (document.visibilityState === "visible" && Date.now() - lastRefreshAt >= fullRefreshMs) {
                refresh();
            }
        };

        void check();
        const timer = setInterval(() => {
            void check();
            fallback();
        }, checkIntervalMs);
        const onVisible = () => void check();
        window.addEventListener("focus", onVisible);
        document.addEventListener("visibilitychange", onVisible);

        return () => {
            clearInterval(timer);
            window.removeEventListener("focus", onVisible);
            document.removeEventListener("visibilitychange", onVisible);
        };
    }, [checkIntervalMs, fullRefreshMs, router]);

    return null;
}
