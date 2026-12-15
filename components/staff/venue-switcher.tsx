"use client";

import { useState } from "react";

export type VenueOption = { id: number; name: string };

/** Lets a staff login that manages several venues pick the one they are working on. */
export function VenueSwitcher({ venues, activeId }: { venues: VenueOption[]; activeId: number | null }) {
    const [isSwitching, setIsSwitching] = useState(false);
    const [error, setError] = useState(false);

    async function switchVenue(turfId: number) {
        setIsSwitching(true);
        setError(false);
        try {
            const response = await fetch("/api/auth/active-venue", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ turfId }),
            });
            if (!response.ok) {
                setError(true);
                setIsSwitching(false);
                return;
            }
            // Reload with the new venue. Ground filters and open bookings belong to the old
            // venue, so only the page itself (and the schedule's date) carries over.
            const { pathname, searchParams } = new URL(window.location.href);
            const date = searchParams.get("date");
            const target =
                pathname === "/staff/schedule"
                    ? `/staff/schedule${date ? `?date=${encodeURIComponent(date)}` : ""}`
                    : pathname === "/staff/booking"
                      ? "/staff/booking"
                      : "/staff";
            window.location.assign(target);
        } catch {
            setError(true);
            setIsSwitching(false);
        }
    }

    return (
        <label className="flex items-center gap-2 text-sm font-medium text-slate-600">
            <span className="uppercase tracking-wide">Venue</span>
            <select
                aria-label="Venue you are managing"
                className={`rounded-lg border bg-white px-3 py-2 text-sm font-semibold text-slate-900 ${
                    error ? "border-red-400" : "border-indigo-300"
                }`}
                disabled={isSwitching}
                key={activeId ?? "none"}
                defaultValue={activeId ?? undefined}
                onChange={(event) => void switchVenue(Number(event.target.value))}
                title={error ? "Could not switch venue. Try again." : undefined}
            >
                {venues.map((venue) => (
                    <option key={venue.id} value={venue.id}>
                        {venue.name}
                    </option>
                ))}
            </select>
        </label>
    );
}
