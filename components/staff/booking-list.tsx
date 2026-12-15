"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition, type ChangeEvent, type FormEvent } from "react";

import { AVAILABLEPLATFORMS } from "@/db/model/constants";

type Booking = {
    id: number;
    name: string;
    contactNumber: string;
    note?: string | null;
    date: string;
    total: number;
    amountPaid: number;
    turfName?: string | null;
    groundName?: string | null;
};

type Ground = {
    id: number;
    name: string;
    turfName?: string;
};

type ManagedTurf = {
    name: string;
    address: string | null | undefined;
    groundCount: number;
    headingLabel: string;
    description: string;
};

export type PaymentFilter = "ALL" | "PAID" | "UNPAID";

const currencyFormatter = new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
});

export function BookingList({
    bookings,
    managedTurf,
    grounds,
    search,
    startDate,
    endDate,
    selectedGroundIds,
    selectedPlatform,
    paymentFilter,
    page,
    pageSize,
    totalBookings,
    totalPages,
    basePath = "/staff",
    bookingDetailBasePath = "/staff/booking",
}: {
    bookings: Booking[];
    managedTurf: ManagedTurf;
    grounds: Ground[];
    search: string;
    startDate: string;
    endDate: string;
    selectedGroundIds: number[];
    selectedPlatform: (typeof AVAILABLEPLATFORMS)[number] | "ALL";
    paymentFilter: PaymentFilter;
    page: number;
    pageSize: number;
    totalBookings: number;
    totalPages: number;
    basePath?: string;
    bookingDetailBasePath?: string;
}) {
    const router = useRouter();
    const [isPending, startTransition] = useTransition();
    const searchTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);

    function navigateWithFilters(form: HTMLFormElement) {
        const params = new URLSearchParams();
        const formData = new FormData(form);
        formData.forEach((value, key) => {
            if (key !== "ground" && typeof value === "string" && value !== "") {
                params.set(key, value);
            }
        });
        // Several grounds can be ticked at once; send them as one comma-separated value.
        const groundIds = formData
            .getAll("ground")
            .filter((value): value is string => typeof value === "string" && value !== "");
        if (groundIds.length > 0) {
            params.set("ground", groundIds.join(","));
        }

        const query = params.toString();
        startTransition(() => {
            router.replace(query ? `${basePath}?${query}` : basePath, { scroll: false });
        });
    }

    function handleFilterChange(event: ChangeEvent<HTMLFormElement>) {
        const form = event.currentTarget;
        const target = event.target;

        if (searchTimeout.current) {
            clearTimeout(searchTimeout.current);
            searchTimeout.current = null;
        }

        if (target instanceof HTMLInputElement && target.name === "search") {
            searchTimeout.current = setTimeout(() => {
                navigateWithFilters(form);
                searchTimeout.current = null;
            }, 300);
            return;
        }

        navigateWithFilters(form);
    }

    function handleFormSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (searchTimeout.current) {
            clearTimeout(searchTimeout.current);
            searchTimeout.current = null;
        }
        navigateWithFilters(event.currentTarget);
    }

    function pageHref(targetPage: number) {
        const params = new URLSearchParams();
        if (search) params.set("search", search);
        if (startDate) params.set("startDate", startDate);
        if (endDate) params.set("endDate", endDate);
        if (selectedGroundIds.length > 0) params.set("ground", selectedGroundIds.join(","));
        if (selectedPlatform !== "ALL") params.set("platform", selectedPlatform);
        if (paymentFilter !== "ALL") params.set("payment", paymentFilter);
        params.set("limit", String(pageSize));
        params.set("page", String(targetPage));
        return `${basePath}?${params.toString()}`;
    }

    function goToPage(targetPage: number) {
        if (searchTimeout.current) {
            clearTimeout(searchTimeout.current);
            searchTimeout.current = null;
        }

        startTransition(() => {
            router.push(pageHref(targetPage), { scroll: false });
        });
    }

    const firstBooking = totalBookings === 0 ? 0 : (page - 1) * pageSize + 1;
    const lastBooking = Math.min(page * pageSize, totalBookings);
    const visiblePages = getVisiblePages(page, totalPages);

    return (
        <main className="min-h-screen bg-slate-100 px-4 py-8 sm:px-6">
            <div className="mx-auto max-w-360 space-y-6">
                <header>
                    <h1 className="text-3xl font-bold text-slate-900">Bookings</h1>
                    <p className="mt-2 text-slate-600">
                        Search bookings and review their payment status.
                    </p>
                </header>

                <section
                    aria-labelledby="managed-turf-heading"
                    className="rounded-2xl border border-indigo-100 bg-white p-5 shadow-sm sm:p-6"
                >
                    <div className="flex flex-wrap items-start justify-between gap-4">
                        <div>
                            <p className="text-xs font-semibold uppercase tracking-widest text-indigo-600">
                                {managedTurf.headingLabel}
                            </p>
                            <h2
                                className="mt-2 text-xl font-bold text-slate-900"
                                id="managed-turf-heading"
                            >
                                {managedTurf.name}
                            </h2>
                            <p className="mt-1 text-sm text-slate-600">
                                {managedTurf.address || "No address has been added for this turf."}
                            </p>
                        </div>
                        <span className="rounded-full bg-indigo-50 px-3 py-1.5 text-sm font-semibold text-indigo-700">
                            {managedTurf.groundCount}{" "}
                            {managedTurf.groundCount === 1 ? "ground" : "grounds"}
                        </span>
                    </div>
                    <p className="mt-4 border-t border-slate-100 pt-4 text-sm text-slate-500">
                        {managedTurf.description}
                    </p>
                </section>

                <form
                    action={basePath}
                    className="grid gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:grid-cols-2 sm:items-end 2xl:grid-cols-[minmax(0,1fr)_auto_auto_auto_auto_auto]"
                    method="get"
                    onChange={handleFilterChange}
                    onSubmit={handleFormSubmit}
                    role="search"
                >
                    <input name="limit" type="hidden" value={pageSize} />
                    <input name="page" type="hidden" value="1" />
                    <GroundFilter
                        grounds={grounds}
                        selectedGroundIds={selectedGroundIds}
                        onClear={navigateWithFilters}
                    />
                    <div>
                        <label
                            className="mb-1.5 block text-sm font-medium text-slate-700"
                            htmlFor="booking-search"
                        >
                            Search by customer or booking ID
                        </label>
                        <input
                            autoComplete="off"
                            className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                            id="booking-search"
                            name="search"
                            placeholder="Enter a name or booking ID"
                            type="search"
                            defaultValue={search}
                        />
                    </div>
                    <div>
                        <label
                            className="mb-1.5 block text-sm font-medium text-slate-700"
                            htmlFor="booking-start-date"
                        >
                            Start date
                        </label>
                        <input
                            className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                            id="booking-start-date"
                            max={endDate || undefined}
                            name="startDate"
                            type="date"
                            defaultValue={startDate}
                        />
                    </div>
                    <div>
                        <label
                            className="mb-1.5 block text-sm font-medium text-slate-700"
                            htmlFor="booking-end-date"
                        >
                            End date
                        </label>
                        <input
                            className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                            id="booking-end-date"
                            min={startDate || undefined}
                            name="endDate"
                            type="date"
                            defaultValue={endDate}
                        />
                    </div>
                    <div>
                        <label
                            className="mb-1.5 block text-sm font-medium text-slate-700"
                            htmlFor="booking-platform-filter"
                        >
                            Booking platform
                        </label>
                        <select
                            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 sm:min-w-40"
                            id="booking-platform-filter"
                            name="platform"
                            defaultValue={selectedPlatform}
                        >
                            <option value="ALL">All platforms</option>
                            {AVAILABLEPLATFORMS.map((platform) => (
                                <option key={platform} value={platform}>
                                    {platform === "GROUNDS"
                                        ? "Grounds"
                                        : platform.charAt(0) + platform.slice(1).toLowerCase()}
                                </option>
                            ))}
                        </select>
                    </div>
                    <div>
                        <label
                            className="mb-1.5 block text-sm font-medium text-slate-700"
                            htmlFor="payment-filter"
                        >
                            Payment status
                        </label>
                        <select
                            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 sm:min-w-40"
                            id="payment-filter"
                            name="payment"
                            defaultValue={paymentFilter}
                        >
                            <option value="ALL">All statuses</option>
                            <option value="PAID">Paid</option>
                            <option value="UNPAID">Unpaid</option>
                        </select>
                    </div>
                </form>

                <p aria-live="polite" className="text-sm text-slate-500">
                    Showing {firstBooking}-{lastBooking} of {totalBookings}{" "}
                    {totalBookings === 1 ? "booking" : "bookings"}
                    {isPending && <span className="ml-2">Updating...</span>}
                </p>

                {bookings.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
                        {totalBookings === 0
                            ? "There are no bookings yet."
                            : "No bookings match your selected filters."}
                    </div>
                ) : (
                    <section
                        aria-label="Bookings"
                        className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2 xl:grid-cols-3"
                    >
                        {bookings.map((booking) => (
                            <BookingCard
                                booking={booking}
                                bookingDetailBasePath={bookingDetailBasePath}
                                key={booking.id}
                            />
                        ))}
                    </section>
                )}
                <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 lg:flex-row lg:items-center lg:justify-between">
                    <form
                        action={basePath}
                        className="flex flex-wrap items-end gap-3"
                        method="get"
                        onChange={handleFilterChange}
                        onSubmit={handleFormSubmit}
                    >
                        {search && <input name="search" type="hidden" value={search} />}
                        {startDate && <input name="startDate" type="hidden" value={startDate} />}
                        {endDate && <input name="endDate" type="hidden" value={endDate} />}
                        {selectedGroundIds.length > 0 && (
                            <input name="ground" type="hidden" value={selectedGroundIds.join(",")} />
                        )}
                        {selectedPlatform !== "ALL" && (
                            <input name="platform" type="hidden" value={selectedPlatform} />
                        )}
                        {paymentFilter !== "ALL" && (
                            <input name="payment" type="hidden" value={paymentFilter} />
                        )}
                        <input name="page" type="hidden" value="1" />
                        <div>
                            <label
                                className="mb-1 block text-xs font-medium text-slate-600"
                                htmlFor="page-size"
                            >
                                Page size
                            </label>
                            <select
                                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                                defaultValue={pageSize}
                                id="page-size"
                                name="limit"
                            >
                                <option value="10">10 per page</option>
                                <option value="25">25 per page</option>
                                <option value="50">50 per page</option>
                                <option value="100">100 per page</option>
                            </select>
                        </div>
                    </form>

                    {totalPages > 0 && (
                        <nav
                            aria-label="Booking pages"
                            aria-busy={isPending}
                            className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
                        >
                            <span className="text-sm text-slate-600">
                                Showing {firstBooking}-{lastBooking} of {totalBookings}
                            </span>
                            <div className="flex flex-wrap items-center justify-center gap-1">
                                {page > 1 ? (
                                    <button
                                        aria-label="Go to previous page"
                                        className="rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50"
                                        disabled={isPending}
                                        onClick={() => goToPage(page - 1)}
                                        type="button"
                                    >
                                        Previous
                                    </button>
                                ) : (
                                    <span className="cursor-not-allowed rounded-lg px-3 py-2 text-sm text-slate-400">
                                        Previous
                                    </span>
                                )}
                                {visiblePages.map((pageNumber, index) =>
                                    pageNumber === "ellipsis" ? (
                                        <span
                                            aria-hidden="true"
                                            className="px-2 text-slate-400"
                                            key={`ellipsis-${index}`}
                                        >
                                            …
                                        </span>
                                    ) : (
                                        <button
                                            aria-current={pageNumber === page ? "page" : undefined}
                                            aria-label={`Go to page ${pageNumber}`}
                                            className={`min-w-10 rounded-lg px-3 py-2 text-center text-sm font-medium ${pageNumber === page
                                                ? "bg-indigo-600 text-white"
                                                : "text-slate-700 hover:bg-slate-100"
                                                } disabled:cursor-not-allowed disabled:opacity-50`}
                                            disabled={isPending || pageNumber === page}
                                            onClick={() => goToPage(pageNumber)}
                                            key={pageNumber}
                                            type="button"
                                        >
                                            {pageNumber}
                                        </button>
                                    ),
                                )}
                                {page < totalPages ? (
                                    <button
                                        aria-label="Go to next page"
                                        className="rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50"
                                        disabled={isPending}
                                        onClick={() => goToPage(page + 1)}
                                        type="button"
                                    >
                                        Next
                                    </button>
                                ) : (
                                    <span className="cursor-not-allowed rounded-lg px-3 py-2 text-sm text-slate-400">
                                        Next
                                    </span>
                                )}
                            </div>
                        </nav>
                    )}
                </div>
            </div>
        </main>
    );
}

function groundLabel(ground: Ground): string {
    return ground.turfName ? `${ground.turfName} · ${ground.name}` : ground.name;
}

/**
 * Dropdown of checkboxes named "ground" so several grounds can be picked at once.
 * Ticking a box bubbles a change event to the surrounding filter form, which re-runs the search.
 */
function GroundFilter({
    grounds,
    selectedGroundIds,
    onClear,
}: {
    grounds: Ground[];
    selectedGroundIds: number[];
    onClear: (form: HTMLFormElement) => void;
}) {
    const [isOpen, setIsOpen] = useState(false);
    const [checkedIds, setCheckedIds] = useState(selectedGroundIds);
    const [syncedKey, setSyncedKey] = useState(selectedGroundIds.join(","));
    const containerRef = useRef<HTMLDivElement>(null);

    // Follow the URL when it changes from elsewhere (e.g. "Clear filters" or back button).
    const selectedKey = selectedGroundIds.join(",");
    if (selectedKey !== syncedKey) {
        setSyncedKey(selectedKey);
        setCheckedIds(selectedGroundIds);
    }

    useEffect(() => {
        if (!isOpen) {
            return;
        }

        function handlePointerDown(event: PointerEvent) {
            if (!containerRef.current?.contains(event.target as Node)) {
                setIsOpen(false);
            }
        }

        function handleKeyDown(event: KeyboardEvent) {
            if (event.key === "Escape") {
                setIsOpen(false);
            }
        }

        document.addEventListener("pointerdown", handlePointerDown);
        document.addEventListener("keydown", handleKeyDown);
        return () => {
            document.removeEventListener("pointerdown", handlePointerDown);
            document.removeEventListener("keydown", handleKeyDown);
        };
    }, [isOpen]);

    const checkedGrounds = grounds.filter((ground) => checkedIds.includes(ground.id));
    const summary =
        checkedGrounds.length === 0
            ? "All grounds"
            : checkedGrounds.length <= 2
              ? checkedGrounds.map(groundLabel).join(", ")
              : `${checkedGrounds.length} grounds selected`;

    return (
        <div className="relative" ref={containerRef}>
            <span className="mb-1.5 block text-sm font-medium text-slate-700" id="ground-filter-label">
                Turf ground
            </span>
            <button
                aria-expanded={isOpen}
                aria-haspopup="true"
                aria-labelledby="ground-filter-label ground-filter-summary"
                className="flex w-full items-center justify-between gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-left text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 sm:min-w-48"
                onClick={() => setIsOpen((open) => !open)}
                type="button"
            >
                <span className="truncate" id="ground-filter-summary">{summary}</span>
                <svg aria-hidden="true" className="h-4 w-4 shrink-0 text-slate-500" fill="none" viewBox="0 0 16 16">
                    <path d="m4 6 4 4 4-4" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" />
                </svg>
            </button>
            {/* Kept mounted while closed so the ticked grounds stay part of the form. */}
            <div
                className={`absolute left-0 z-20 mt-1 w-full min-w-60 rounded-lg border border-slate-200 bg-white p-2 shadow-lg ${isOpen ? "" : "hidden"}`}
            >
                <div className="flex items-center justify-between px-1 pb-2">
                    <span className="text-xs text-slate-500">
                        {checkedIds.length === 0 ? "Showing all grounds" : `${checkedIds.length} selected`}
                    </span>
                    <button
                        className="text-xs font-semibold text-indigo-600 hover:text-indigo-700 disabled:cursor-not-allowed disabled:text-slate-400"
                        disabled={checkedIds.length === 0}
                        onClick={(event) => {
                            const form = event.currentTarget.form;
                            if (!form) return;
                            form.querySelectorAll<HTMLInputElement>('input[type="checkbox"][name="ground"]').forEach((input) => {
                                input.checked = false;
                            });
                            setCheckedIds([]);
                            onClear(form);
                        }}
                        type="button"
                    >
                        Clear
                    </button>
                </div>
                {grounds.length === 0 ? (
                    <p className="px-1 py-2 text-sm text-slate-500">No grounds yet.</p>
                ) : (
                    <ul className="max-h-72 space-y-0.5 overflow-y-auto">
                        {grounds.map((ground) => (
                            <li key={ground.id}>
                                <label className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm text-slate-800 hover:bg-indigo-50">
                                    <input
                                        checked={checkedIds.includes(ground.id)}
                                        className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                                        name="ground"
                                        onChange={(event) => {
                                            const { checked } = event.target;
                                            setCheckedIds((ids) =>
                                                checked ? [...ids, ground.id] : ids.filter((id) => id !== ground.id),
                                            );
                                        }}
                                        type="checkbox"
                                        value={ground.id}
                                    />
                                    {groundLabel(ground)}
                                </label>
                            </li>
                        ))}
                    </ul>
                )}
            </div>
        </div>
    );
}

function getVisiblePages(
    currentPage: number,
    totalPages: number,
): Array<number | "ellipsis"> {
    if (totalPages <= 7) {
        return Array.from({ length: totalPages }, (_, index) => index + 1);
    }

    const pages = new Set([
        1,
        totalPages,
        currentPage - 1,
        currentPage,
        currentPage + 1,
    ]);
    const sortedPages = [...pages]
        .filter((pageNumber) => pageNumber > 0 && pageNumber <= totalPages)
        .sort((left, right) => left - right);
    const visiblePages: Array<number | "ellipsis"> = [];

    sortedPages.forEach((pageNumber, index) => {
        if (index > 0 && pageNumber - sortedPages[index - 1] > 1) {
            visiblePages.push("ellipsis");
        }
        visiblePages.push(pageNumber);
    });

    return visiblePages;
}

function BookingCard({
    booking,
    bookingDetailBasePath,
}: {
    booking: Booking;
    bookingDetailBasePath: string;
}) {
    const amountPaid = booking.amountPaid;
    const amountDue = Math.max(0, booking.total - amountPaid);
    const isPaid = amountDue === 0;

    return (
        <article className="w-full min-w-0 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:shadow-md sm:p-6">
            <div className="space-y-5">
                <div className="grid w-full grid-cols-2 gap-4">
                    <div className="min-w-0">
                        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                            Booking ID
                        </p>
                        <h2 className="mt-1 text-lg font-bold text-slate-900">#{booking.id}</h2>
                        {booking.turfName ? (
                            <p className="mt-1 wrap-break-word text-sm text-slate-600">{booking.turfName}</p>
                        ) : null}
                        {booking.groundName ? (
                            <p className="mt-1 wrap-break-word text-sm text-slate-500">
                                {booking.groundName}
                            </p>
                        ) : null}
                    </div>
                    <div className="min-w-0 border-l border-slate-100 pl-4 text-left">
                        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                            Customer Details
                        </p>
                        <p className="mt-2 text-xs font-medium uppercase tracking-wide text-slate-500">
                            Name
                        </p>
                        <p className="mt-0.5 wrap-break-word font-semibold text-slate-900">{booking.name}</p>
                        {booking.contactNumber && (
                            <>
                                <p className="mt-2 text-xs font-medium uppercase tracking-wide text-slate-500">
                                    Contact
                                </p>
                                <a
                                    className="mt-0.5 inline-block break-all text-sm text-slate-600 hover:text-indigo-700 hover:underline"
                                    href={`tel:${booking.contactNumber}`}
                                >
                                    {booking.contactNumber}
                                </a>
                            </>
                        )}
                        {booking.note && (
                            <>
                                <p className="mt-2 text-xs font-medium uppercase tracking-wide text-slate-500">
                                    Note
                                </p>
                                <p
                                    className="mt-0.5 line-clamp-3 whitespace-pre-wrap break-words text-sm text-slate-700"
                                    title={booking.note}
                                >
                                    {booking.note}
                                </p>
                            </>
                        )}
                    </div>
                </div>

                <div className="grid w-full grid-cols-2 gap-4 border-t border-slate-100 pt-4 text-left">
                    <div>
                        <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
                            Booking total
                        </p>
                        <p className="mt-1 font-semibold text-slate-900">
                            {currencyFormatter.format(booking.total)}
                        </p>
                    </div>
                    <div>
                        <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
                            Payment status
                        </p>
                        <span
                            className={
                                isPaid
                                    ? "mt-1 inline-flex rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700"
                                    : "mt-1 inline-flex rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800"
                            }
                        >
                            {isPaid ? "Paid" : "Unpaid"}
                        </span>
                    </div>
                    <div className="col-span-2 grid grid-cols-2 gap-4 border-t border-slate-100 pt-3">
                        <div>
                            <p className="text-sm font-medium text-slate-600">Amount paid</p>
                            <p className="mt-1 text-lg font-bold text-emerald-700">
                                {currencyFormatter.format(amountPaid)}
                            </p>
                        </div>
                        <div>
                            <p className="text-sm font-medium text-slate-600">Amount due</p>
                            <p className="mt-1 text-lg font-bold text-slate-900">
                                {currencyFormatter.format(amountDue)}
                            </p>
                        </div>
                    </div>
                    <Link
                        className="col-span-2 justify-self-start text-sm font-semibold text-indigo-700 hover:text-indigo-900 hover:underline"
                        href={`${bookingDetailBasePath}/${booking.id}`}
                    >
                        View booking details
                    </Link>
                </div>
            </div>
        </article>
    );
}
