"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";

import { getApiError } from "@/components/admin/forms/admin-form-utils";
import {
    createPaymentFormValidator,
    type CreatePaymentFormInput,
    type CreatePaymentFormValues,
} from "@/validators/payment.validator";

type PaymentRecord = {
    id: number;
    amount: number;
    paymentMode: string;
    paymentDescription: string | null;
};

type PaymentRecordsProps = {
    bookingId: number;
    amountPaid: number;
    remainingAmount: number;
    payments: PaymentRecord[];
    isPaid: boolean;
    canManagePaidBookings?: boolean;
};

const currencyFormatter = new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
});

export function PaymentRecords({
    bookingId,
    amountPaid,
    remainingAmount,
    payments,
    isPaid,
    canManagePaidBookings = false,
}: PaymentRecordsProps) {
    const router = useRouter();
    const [isOpen, setIsOpen] = useState(false);
    const [isRemoving, setIsRemoving] = useState(false);
    const [requestError, setRequestError] = useState("");
    const canEdit = !isPaid || canManagePaidBookings;
    const {
        register,
        handleSubmit,
        reset,
        clearErrors,
        setError,
        formState: { errors, isSubmitting },
    } = useForm<CreatePaymentFormInput, unknown, CreatePaymentFormValues>({
        resolver: zodResolver(createPaymentFormValidator),
        defaultValues: {
            amount: "",
            paymentMode: "CASH",
            paymentDescription: "",
        },
    });
    const canRecordPayment = canEdit && remainingAmount > 0;

    async function addPayment(values: CreatePaymentFormValues) {
        setRequestError("");

        if (values.amount > remainingAmount) {
            setError("amount", {
                type: "validate",
                message: `Overpayment: amount cannot exceed the remaining balance of ${currencyFormatter.format(remainingAmount)}.`,
            });
            return;
        }

        try {
            const response = await fetch(`/api/booking/${bookingId}/payments`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(values),
            });
            const result: unknown = await response.json();

            if (!response.ok) {
                throw new Error(getApiError(result));
            }

            reset();
            setIsOpen(false);
            router.refresh();
        } catch (submitError) {
            setRequestError(
                submitError instanceof Error
                    ? submitError.message
                    : "Could not record the payment.",
            );
        }
    }

    async function removePayment(paymentId: number) {
        setRequestError("");
        setIsRemoving(true);

        try {
            const response = await fetch(`/api/booking/${bookingId}/payments`, {
                method: "DELETE",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ paymentId }),
            });
            const result: unknown = await response.json();

            if (!response.ok) {
                throw new Error(getApiError(result));
            }

            router.refresh();
        } catch (removeError) {
            setRequestError(
                removeError instanceof Error
                    ? removeError.message
                    : "Could not remove the payment.",
            );
        } finally {
            setIsRemoving(false);
        }
    }

    return (
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-5">
                <h2 className="text-lg font-bold text-slate-900">Payments received</h2>
                <button
                    aria-expanded={isOpen && canRecordPayment}
                    aria-label={isOpen && canRecordPayment ? "Close payment form" : "Record payment"}
                    className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-indigo-200 text-indigo-700 hover:bg-indigo-50 disabled:cursor-not-allowed disabled:opacity-50"
                    disabled={!canRecordPayment || isSubmitting || isRemoving}
                    onClick={() => {
                        setIsOpen((open) => !open);
                        setRequestError("");
                        clearErrors();
                    }}
                    title="Record payment"
                    type="button"
                >
                    {isOpen && canRecordPayment ? (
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

            {requestError ? (
                <p className="mx-6 mt-4 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700" role="alert">
                    {requestError}
                </p>
            ) : null}

            {isOpen && canRecordPayment ? (
                <form
                    className="mx-6 mb-6 mt-8 space-y-4 rounded-xl bg-slate-50 p-4"
                    noValidate
                    onSubmit={handleSubmit(addPayment)}
                >
                    <div className="grid gap-4 sm:grid-cols-2">
                        <label className="text-sm font-medium text-slate-700">
                            Amount paid (₹)
                            <input
                                autoComplete="off"
                                aria-describedby={errors.amount ? "payment-amount-error" : undefined}
                                aria-invalid={Boolean(errors.amount)}
                                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                                max={Math.min(remainingAmount, 1_000_000)}
                                min={1}
                                required
                                step={1}
                                type="number"
                                {...register("amount")}
                            />
                            {errors.amount ? (
                                <span className="mt-1 block text-xs text-red-700" id="payment-amount-error">
                                    {errors.amount.message}
                                </span>
                            ) : null}
                        </label>
                        <label className="text-sm font-medium text-slate-700">
                            Payment mode
                            <select
                                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                                {...register("paymentMode")}
                            >
                                <option value="CASH">Cash</option>
                                <option value="UPI">UPI</option>
                            </select>
                        </label>
                        <label className="text-sm font-medium text-slate-700 sm:col-span-2">
                            Description (optional)
                            <input
                                aria-describedby={
                                    errors.paymentDescription
                                        ? "payment-description-error"
                                        : undefined
                                }
                                aria-invalid={Boolean(errors.paymentDescription)}
                                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                                maxLength={500}
                                {...register("paymentDescription")}
                            />
                            {errors.paymentDescription ? (
                                <span
                                    className="mt-1 block text-xs text-red-700"
                                    id="payment-description-error"
                                >
                                    {errors.paymentDescription.message}
                                </span>
                            ) : null}
                        </label>
                    </div>
                    <button
                        className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
                        disabled={isSubmitting || isRemoving}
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
                                <p className="font-medium text-slate-900">{payment.paymentMode}</p>
                                <p className="mt-1 text-sm text-slate-500">
                                    {payment.paymentDescription || "No description"}
                                </p>
                            </div>
                            <div className="flex items-center gap-4">
                                <p className="font-semibold text-slate-900">
                                    {payment.amount > 0
                                        ? currencyFormatter.format(payment.amount)
                                        : "Amount not recorded"}
                                </p>
                                <button
                                    aria-label="Remove payment"
                                    className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-red-200 text-red-600 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50"
                                    disabled={!canEdit || isSubmitting || isRemoving}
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
                        </div>
                    ))}
                </div>
            )}
        </section>
    );
}
