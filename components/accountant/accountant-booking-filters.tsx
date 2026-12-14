"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, type ChangeEvent } from "react";

import { AVAILABLEPLATFORMS } from "@/db/model/constants";

type TurfOption = {
    id: number;
    name: string | null;
};

const PAGE_SIZE_OPTIONS = [10, 25, 50, 100] as const;

export function AccountantBookingFilters({
    turfs,
    turfId,
    bookingId,
    startDate,
    endDate,
    platform,
    pageSize,
}: {
    turfs: TurfOption[];
    turfId: number | null;
    bookingId: number | null;
    startDate: string;
    endDate: string;
    platform: (typeof AVAILABLEPLATFORMS)[number] | "ALL";
    pageSize: number;
}) {
    const router = useRouter();
    const bookingIdTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);

    function navigateWithFilters(form: HTMLFormElement) {
        const query = new URLSearchParams();
        new FormData(form).forEach((value, key) => {
            if (typeof value === "string" && value !== "") {
                query.set(key, value);
            }
        });
        query.set("page", "1");
        router.replace(`/accountant?${query.toString()}`, { scroll: false });
    }

    function handleChange(event: ChangeEvent<HTMLFormElement>) {
        const target = event.target;
        const form = event.currentTarget;

        if (bookingIdTimeout.current) {
            clearTimeout(bookingIdTimeout.current);
            bookingIdTimeout.current = null;
        }

        if (target instanceof HTMLInputElement && target.name === "bookingId") {
            bookingIdTimeout.current = setTimeout(() => {
                navigateWithFilters(form);
                bookingIdTimeout.current = null;
            }, 300);
            return;
        }

        navigateWithFilters(form);
    }

    return (
        <form
            action="/accountant"
            className="grid gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:grid-cols-2 lg:grid-cols-3"
            method="get"
            onChange={handleChange}
        >
            <div>
                <label
                    className="mb-1.5 block text-sm font-medium text-slate-700"
                    htmlFor="accountant-turf-filter"
                >
                    Turf
                </label>
                <select
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-slate-900"
                    defaultValue={turfId ?? ""}
                    id="accountant-turf-filter"
                    name="turf"
                >
                    <option value="">All turfs</option>
                    {turfs.map((option) => (
                        <option key={option.id} value={option.id}>
                            {option.name ?? `Turf ${option.id}`}
                        </option>
                    ))}
                </select>
            </div>
            <div>
                <label
                    className="mb-1.5 block text-sm font-medium text-slate-700"
                    htmlFor="accountant-platform-filter"
                >
                    Booking platform
                </label>
                <select
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-slate-900"
                    defaultValue={platform}
                    id="accountant-platform-filter"
                    name="platform"
                >
                    <option value="ALL">All platforms</option>
                    {AVAILABLEPLATFORMS.map((option) => (
                        <option key={option} value={option}>
                            {option === "GROUNDS"
                                ? "Grounds"
                                : option.charAt(0) + option.slice(1).toLowerCase()}
                        </option>
                    ))}
                </select>
            </div>
            <div>
                <label
                    className="mb-1.5 block text-sm font-medium text-slate-700"
                    htmlFor="accountant-booking-filter"
                >
                    Booking ID
                </label>
                <input
                    className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-slate-900"
                    defaultValue={bookingId ?? ""}
                    id="accountant-booking-filter"
                    min="1"
                    name="bookingId"
                    placeholder="Enter booking ID"
                    type="number"
                />
            </div>
            <div>
                <label
                    className="mb-1.5 block text-sm font-medium text-slate-700"
                    htmlFor="accountant-start-date"
                >
                    Start date
                </label>
                <input
                    className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-slate-900"
                    defaultValue={startDate}
                    id="accountant-start-date"
                    max={endDate || undefined}
                    name="startDate"
                    type="date"
                />
            </div>
            <div>
                <label
                    className="mb-1.5 block text-sm font-medium text-slate-700"
                    htmlFor="accountant-end-date"
                >
                    End date
                </label>
                <input
                    className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-slate-900"
                    defaultValue={endDate}
                    id="accountant-end-date"
                    min={startDate || undefined}
                    name="endDate"
                    type="date"
                />
            </div>
            <div>
                <label
                    className="mb-1.5 block text-sm font-medium text-slate-700"
                    htmlFor="accountant-page-size"
                >
                    Results per page
                </label>
                <select
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-slate-900"
                    defaultValue={pageSize}
                    id="accountant-page-size"
                    name="limit"
                >
                    {PAGE_SIZE_OPTIONS.map((size) => (
                        <option key={size} value={size}>{size} per page</option>
                    ))}
                </select>
            </div>
            <div className="flex items-end">
                <Link
                    className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                    href="/accountant"
                >
                    Clear filters
                </Link>
            </div>
        </form>
    );
}
