"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

type PaymentRecord = {
    id: number;
    amount: number;
    paymentMode: string;
    paymentDescription: string | null;
};

type PaymentRecordsProps = {
    bookingId: number;
    amountPaid: number;
    payments: PaymentRecord[];
    isPaid: boolean;
};

const currencyFormatter = new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
});

function getErrorMessage(result: unknown): string {
    if (
        typeof result === "object" &&
        result !== null &&
        "error" in result &&
        typeof result.error === "string"
    ) {
        return result.error;
    }

    return "The request failed. Please try again.";
}

export function PaymentRecords({
    bookingId,
    amountPaid,
    payments,
    isPaid,
}: PaymentRecordsProps) {
    const router = useRouter();
    const [isOpen, setIsOpen] = useState(false);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [error, setError] = useState("");

    async function addPayment(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        setError("");
        setIsSubmitting(true);

        const form = event.currentTarget;
        const formData = new FormData(form);

        try {
            const response = await fetch(`/api/booking/${bookingId}/payments`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    amount: Number(formData.get("amount")),
                    paymentMode: formData.get("paymentMode"),
                    paymentDescription: formData.get("paymentDescription"),
                }),
            });
            const result: unknown = await response.json();

            if (!response.ok) {
                throw new Error(getErrorMessage(result));
            }

            form.reset();
            setIsOpen(false);
            router.refresh();
        } catch (submitError) {
            setError(
                submitError instanceof Error
                    ? submitError.message
                    : "Could not record the payment.",
            );
        } finally {
            setIsSubmitting(false);
        }
    }

    async function removePayment(paymentId: number) {
        setError("");
        setIsSubmitting(true);

        try {
            const response = await fetch(`/api/booking/${bookingId}/payments`, {
                method: "DELETE",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ paymentId }),
            });
            const result: unknown = await response.json();

            if (!response.ok) {
                throw new Error(getErrorMessage(result));
            }

            router.refresh();
        } catch (removeError) {
            setError(
                removeError instanceof Error
                    ? removeError.message
                    : "Could not remove the payment.",
            );
        } finally {
            setIsSubmitting(false);
        }
    }

    return (
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-5">
                <h2 className="text-lg font-bold text-slate-900">Payments received</h2>
                <button
                    aria-expanded={isOpen && !isPaid}
                    aria-label={isOpen && !isPaid ? "Close payment form" : "Record payment"}
                    className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-indigo-200 text-indigo-700 hover:bg-indigo-50 disabled:cursor-not-allowed disabled:opacity-50"
                    disabled={isPaid || isSubmitting}
                    onClick={() => {
                        setIsOpen((open) => !open);
                        setError("");
                    }}
                    title="Record payment"
                    type="button"
                >
                    {isOpen && !isPaid ? (
                        <svg aria-hidden="true" className="h-5 w-5" fill="none" viewBox="0 0 24 24">
                            <path d="m6 6 12 12M18 6 6 18" stroke="currentColor" strokeLinecap="round" strokeWidth="2" />
                        </svg>
                    ) : (
                        <svg aria-hidden="true" className="h-5 w-5" fill="none" viewBox="0 0 24 24">
                            <path d="M12 5v14m-7-7h14" stroke="currentColor" strokeLinecap="round" strokeWidth="2" />
                        </svg>
                    )}
                </button>
            </div>

            <div className="border-b border-slate-100 px-6 py-5">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Total amount paid so far
                </p>
                <p className="mt-1 text-2xl font-bold text-slate-900">
                    {currencyFormatter.format(amountPaid)}
                </p>
            </div>

            {error ? (
                <p className="mx-6 mt-4 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700" role="alert">
                    {error}
                </p>
            ) : null}

            {isOpen && !isPaid ? (
                <form className="m-6 space-y-4 rounded-xl bg-slate-50 p-4" onSubmit={addPayment}>
                    <div className="grid gap-4 sm:grid-cols-2">
                        <label className="text-sm font-medium text-slate-700">
                            Amount paid (₹)
                            <input
                                autoComplete="off"
                                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                                max={1_000_000}
                                min={1}
                                name="amount"
                                required
                                step={1}
                                type="number"
                            />
                        </label>
                        <label className="text-sm font-medium text-slate-700">
                            Payment mode
                            <select
                                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                                defaultValue="CASH"
                                name="paymentMode"
                            >
                                <option value="CASH">Cash</option>
                                <option value="UPI">UPI</option>
                            </select>
                        </label>
                        <label className="text-sm font-medium text-slate-700 sm:col-span-2">
                            Description (optional)
                            <input
                                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                                maxLength={500}
                                name="paymentDescription"
                            />
                        </label>
                    </div>
                    <button
                        className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
                        disabled={isSubmitting}
                        type="submit"
                    >
                        {isSubmitting ? "Saving payment..." : "Add payment"}
                    </button>
                </form>
            ) : null}

            {payments.length === 0 ? (
                <p className="px-6 py-5 text-sm text-slate-500">No payment records yet.</p>
            ) : (
                <div className="divide-y divide-slate-100 px-6">
                    {payments.map((payment) => (
                        <div
                            className="flex items-center justify-between gap-4 py-4"
                            key={payment.id}
                        >
                            <div>
                                <p className="font-medium text-slate-900">
                                    {payment.paymentMode} · {payment.amount > 0
                                        ? currencyFormatter.format(payment.amount)
                                        : "Amount not recorded"}
                                </p>
                                <p className="mt-1 text-sm text-slate-500">
                                    {payment.paymentDescription || "No description"}
                                </p>
                            </div>
                            <button
                                aria-label="Remove payment"
                                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-red-200 text-red-600 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50"
                                disabled={isPaid || isSubmitting}
                                onClick={() => void removePayment(payment.id)}
                                title="Remove payment"
                                type="button"
                            >
                                <svg aria-hidden="true" className="h-5 w-5" fill="none" viewBox="0 0 24 24">
                                    <path
                                        d="M4 7h16m-10 4v6m4-6v6M5 7l1 14h12l1-14M9 7V4h6v3"
                                        stroke="currentColor"
                                        strokeLinecap="round"
                                        strokeLinejoin="round"
                                        strokeWidth="1.8"
                                    />
                                </svg>
                            </button>
                        </div>
                    ))}
                </div>
            )}
        </section>
    );
}
