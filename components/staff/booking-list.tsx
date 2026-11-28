"use client";

import Link from "next/link";
import { useMemo, useState } from "react";

type Booking = {
    id: number;
    name: string;
    contactNumber: string;
    date: string;
    groundId: number;
    total: number;
    amountPaid: number;
};

type Ground = {
    id: number;
    name: string;
};

type PaymentFilter = "ALL" | "PAID" | "UNPAID";

const currencyFormatter = new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
});

export function BookingList({
    bookings,
    grounds,
}: {
    bookings: Booking[];
    grounds: Ground[];
}) {
    const [search, setSearch] = useState("");
    const [paymentFilter, setPaymentFilter] = useState<PaymentFilter>("ALL");
    const [bookingDate, setBookingDate] = useState("");
    const [groundId, setGroundId] = useState("");

    const filteredBookings = useMemo(() => {
        const query = search.trim().toLocaleLowerCase();

        return bookings.filter((booking) => {
            const matchesSearch =
                query.length === 0 ||
                booking.name.toLocaleLowerCase().includes(query) ||
                String(booking.id).includes(query);
            const isPaid = booking.amountPaid >= booking.total;
            const matchesPayment =
                paymentFilter === "ALL" ||
                (paymentFilter === "PAID" ? isPaid : !isPaid);
            const matchesDate = bookingDate === "" || booking.date === bookingDate;
            const matchesGround = groundId === "" || String(booking.groundId) === groundId;

            return matchesSearch && matchesPayment && matchesDate && matchesGround;
        });
    }, [bookingDate, bookings, groundId, paymentFilter, search]);

    return (
        <main className="min-h-screen bg-slate-100 px-4 py-8 sm:px-6">
            <div className="mx-auto max-w-6xl space-y-6">
                <header>
                    <h1 className="text-3xl font-bold text-slate-900">Bookings</h1>
                    <p className="mt-2 text-slate-600">
                        Search bookings and review their payment status.
                    </p>
                </header>

                <section
                    aria-label="Booking filters"
                    className="grid gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:grid-cols-2 sm:items-end xl:grid-cols-[minmax(0,1fr)_auto_auto_auto]"
                >
                    <div>
                        <label
                            className="mb-1.5 block text-sm font-medium text-slate-700"
                            htmlFor="ground-filter"
                        >
                            Turf ground
                        </label>
                        <select
                            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 sm:min-w-40"
                            id="ground-filter"
                            onChange={(event) => setGroundId(event.currentTarget.value)}
                            value={groundId}
                        >
                            <option value="">All grounds</option>
                            {grounds.map((ground) => (
                                <option key={ground.id} value={ground.id}>
                                    {ground.name}
                                </option>
                            ))}
                        </select>
                    </div>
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
                            onChange={(event) => setSearch(event.target.value)}
                            placeholder="Enter a name or booking ID"
                            type="search"
                            value={search}
                        />
                    </div>
                    <div>
                        <label
                            className="mb-1.5 block text-sm font-medium text-slate-700"
                            htmlFor="booking-date"
                        >
                            Booking date
                        </label>
                        <input
                            className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                            id="booking-date"
                            onChange={(event) => setBookingDate(event.target.value)}
                            type="date"
                            value={bookingDate}
                        />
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
                            onChange={(event) => {
                                const value = event.currentTarget.value;
                                if (value === "ALL" || value === "PAID" || value === "UNPAID") {
                                    setPaymentFilter(value);
                                }
                            }}
                            value={paymentFilter}
                        >
                            <option value="ALL">All statuses</option>
                            <option value="PAID">Paid</option>
                            <option value="UNPAID">Unpaid</option>
                        </select>
                    </div>
                </section>

                <p aria-live="polite" className="text-sm text-slate-500">
                    Showing {filteredBookings.length} of {bookings.length}{" "}
                    {bookings.length === 1 ? "booking" : "bookings"}
                </p>

                {filteredBookings.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
                        {bookings.length === 0
                            ? "There are no bookings yet."
                            : "No bookings match your selected filters."}
                    </div>
                ) : (
                    <section aria-label="Bookings" className="space-y-4">
                        {filteredBookings.map((booking) => (
                            <BookingCard booking={booking} key={booking.id} />
                        ))}
                    </section>
                )}
            </div>
        </main>
    );
}

function BookingCard({ booking }: { booking: Booking }) {
    const amountPaid = booking.amountPaid;
    const amountDue = Math.max(0, booking.total - amountPaid);
    const isPaid = amountDue === 0;

    return (
        <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:shadow-md sm:p-6">
            <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                        Booking ID
                    </p>
                    <h2 className="mt-1 text-lg font-bold text-slate-900">#{booking.id}</h2>
                    <div className="mt-4 border-t border-slate-100 pt-3">
                        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                            Customer Details
                        </p>
                        <p className="mt-2 text-xs font-medium uppercase tracking-wide text-slate-500">
                            Name
                        </p>
                        <p className="mt-0.5 font-semibold text-slate-900">{booking.name}</p>
                        <p className="mt-2 text-xs font-medium uppercase tracking-wide text-slate-500">
                            Contact
                        </p>
                        <a
                            className="mt-0.5 inline-block text-sm text-slate-600 hover:text-indigo-700 hover:underline"
                            href={`tel:${booking.contactNumber}`}
                        >
                            {booking.contactNumber}
                        </a>
                    </div>
                </div>

                <div className="grid grid-cols-2 gap-4 border-t border-slate-100 pt-4 sm:min-w-72 sm:border-l sm:border-t-0 sm:pl-6 sm:pt-0">
                    <div>
                        <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
                            Booking total
                        </p>
                        <p className="mt-1 font-semibold text-slate-900">
                            {currencyFormatter.format(booking.total)}
                        </p>
                    </div>
                    <div className="text-right">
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
                        <div className="text-right">
                            <p className="text-sm font-medium text-slate-600">Amount due</p>
                            <p className="mt-1 text-lg font-bold text-slate-900">
                                {currencyFormatter.format(amountDue)}
                            </p>
                        </div>
                    </div>
                    <Link
                        className="col-span-2 justify-self-end text-sm font-semibold text-indigo-700 hover:text-indigo-900 hover:underline"
                        href={`/staff/pending-booking/${booking.id}`}
                    >
                        View booking details
                    </Link>
                </div>
            </div>
        </article>
    );
}
