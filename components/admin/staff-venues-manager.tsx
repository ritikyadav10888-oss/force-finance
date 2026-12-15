"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { getApiError } from "@/components/admin/forms/admin-form-utils";

export type StaffLogin = {
    id: number;
    username: string;
    mainTurfId: number | null;
    turfIds: number[];
};

export type Venue = { id: number; name: string };

/** One card per staff login: tick the venues it manages and choose its main venue. */
export function StaffVenuesManager({ staff, venues }: { staff: StaffLogin[]; venues: Venue[] }) {
    const [filter, setFilter] = useState("");
    const query = filter.trim().toLowerCase();
    const venueName = (id: number | null) => venues.find((venue) => venue.id === id)?.name ?? "—";
    const shown = staff.filter(
        (login) =>
            !query ||
            login.username.toLowerCase().includes(query) ||
            login.turfIds.some((id) => venueName(id).toLowerCase().includes(query)),
    );

    return (
        <div className="space-y-4">
            <label className="block max-w-sm text-sm font-medium text-slate-700">
                Search
                <input
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900"
                    onChange={(event) => setFilter(event.target.value)}
                    placeholder="Name or venue"
                    value={filter}
                />
            </label>
            {shown.length === 0 ? (
                <p className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center text-sm text-slate-500">
                    No staff logins match.
                </p>
            ) : (
                <div className="grid gap-4 md:grid-cols-2">
                    {shown.map((login) => (
                        <StaffCard key={login.id} login={login} venues={venues} />
                    ))}
                </div>
            )}
        </div>
    );
}

function StaffCard({ login, venues }: { login: StaffLogin; venues: Venue[] }) {
    const router = useRouter();
    const [selected, setSelected] = useState<number[]>(login.turfIds);
    const [main, setMain] = useState<number | null>(login.mainTurfId ?? login.turfIds[0] ?? null);
    const [isSaving, setIsSaving] = useState(false);
    const [error, setError] = useState("");
    const [saved, setSaved] = useState(false);

    const isDirty =
        main !== (login.mainTurfId ?? login.turfIds[0] ?? null) ||
        selected.length !== login.turfIds.length ||
        selected.some((id) => !login.turfIds.includes(id));

    function toggle(id: number) {
        setSaved(false);
        setSelected((current) => {
            const next = current.includes(id) ? current.filter((value) => value !== id) : [...current, id];
            if (!next.includes(main ?? -1)) {
                setMain(next[0] ?? null);
            }
            return next;
        });
    }

    async function save() {
        if (main === null || selected.length === 0) {
            setError("Pick at least one venue.");
            return;
        }
        setIsSaving(true);
        setError("");
        setSaved(false);
        try {
            const response = await fetch(`/api/admin/users/${login.id}/venues`, {
                method: "PUT",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ mainTurfId: main, turfIds: selected }),
            });
            const result: unknown = await response.json().catch(() => null);
            if (!response.ok) {
                setError(getApiError(result));
                return;
            }
            setSaved(true);
            router.refresh();
        } catch {
            setError("Could not save. Please try again.");
        } finally {
            setIsSaving(false);
        }
    }

    return (
        <article className="rounded-2xl bg-white p-5 shadow-sm">
            <div className="flex items-start justify-between gap-3">
                <div>
                    <h2 className="text-lg font-bold text-slate-900">{login.username}</h2>
                    <p className="text-sm text-slate-500">
                        {selected.length === 1
                            ? "Manages 1 venue"
                            : `Manages ${selected.length} venues — can switch between them`}
                    </p>
                </div>
                {selected.length > 1 && (
                    <span className="rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700">
                        Manager
                    </span>
                )}
            </div>

            <fieldset className="mt-4">
                <legend className="text-xs font-semibold uppercase tracking-wide text-slate-500">Venues</legend>
                <ul className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1.5">
                    {venues.map((venue) => (
                        <li key={venue.id}>
                            <label className="flex items-center gap-2 text-sm text-slate-800">
                                <input
                                    checked={selected.includes(venue.id)}
                                    className="h-4 w-4 accent-indigo-600"
                                    onChange={() => toggle(venue.id)}
                                    type="checkbox"
                                />
                                {venue.name}
                            </label>
                        </li>
                    ))}
                </ul>
            </fieldset>

            {selected.length > 1 && (
                <label className="mt-4 block text-sm font-medium text-slate-700">
                    Main venue (opens first after login)
                    <select
                        className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900"
                        onChange={(event) => {
                            setSaved(false);
                            setMain(Number(event.target.value));
                        }}
                        value={main ?? ""}
                    >
                        {venues
                            .filter((venue) => selected.includes(venue.id))
                            .map((venue) => (
                                <option key={venue.id} value={venue.id}>
                                    {venue.name}
                                </option>
                            ))}
                    </select>
                </label>
            )}

            <div className="mt-4 flex items-center gap-3">
                <button
                    className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
                    disabled={!isDirty || isSaving || selected.length === 0}
                    onClick={() => void save()}
                    type="button"
                >
                    {isSaving ? "Saving..." : "Save venues"}
                </button>
                {saved && !isDirty && <span className="text-sm text-emerald-700">Saved.</span>}
                {error && (
                    <span className="text-sm text-red-700" role="alert">
                        {error}
                    </span>
                )}
            </div>
        </article>
    );
}
