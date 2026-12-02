"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

import { PAYMENTMODE } from "@/db/model/constants";

type AdditionalItemFormProps = {
    bookingId: number;
    isPaid: boolean;
    canManagePaidBookings?: boolean;
};

type RemoveAdditionalItemButtonProps = {
    bookingId: number;
    itemId: number;
    isPaid: boolean;
    canManagePaidBookings?: boolean;
};

export function RemoveAdditionalItemButton({
    bookingId,
    itemId,
    isPaid,
    canManagePaidBookings = false,
}: RemoveAdditionalItemButtonProps) {
    const router = useRouter();
    const [isRemoving, setIsRemoving] = useState(false);
    const [error, setError] = useState("");

    async function removeItem() {
        setError("");
        setIsRemoving(true);

        try {
            const response = await fetch(`/api/booking/${bookingId}/additional-items`, {
                method: "DELETE",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ itemId }),
            });
            const result: unknown = await response.json();

            if (!response.ok) {
                const apiError =
                    typeof result === "object" &&
                    result !== null &&
                    "error" in result &&
                    typeof result.error === "string"
                        ? result.error
                        : "Could not remove the item. Please try again.";
                throw new Error(apiError);
            }

            router.refresh();
        } catch (removeError) {
            setError(
                removeError instanceof Error
                    ? removeError.message
                    : "Could not remove the item. Please try again.",
            );
        } finally {
            setIsRemoving(false);
        }
    }

    return (
        <div className="flex flex-col items-end">
            <button
                aria-label="Remove item"
                className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-red-200 text-red-600 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50"
                disabled={(isPaid && !canManagePaidBookings) || isRemoving}
                onClick={removeItem}
                title="Remove item"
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
            {error ? <span className="mt-1 text-xs text-red-700" role="alert">{error}</span> : null}
        </div>
    );
}

export function AdditionalItemForm({
    bookingId,
    isPaid,
    canManagePaidBookings = false,
}: AdditionalItemFormProps) {
    const router = useRouter();
    const [isOpen, setIsOpen] = useState(false);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [error, setError] = useState("");
    const [message, setMessage] = useState("");
    const canEdit = !isPaid || canManagePaidBookings;

    async function handleSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        setError("");
        setMessage("");
        setIsSubmitting(true);

        const form = event.currentTarget;
        const formData = new FormData(form);
        const paymentAmount = formData.get("paymentAmount");
        const hasPayment = typeof paymentAmount === "string" && paymentAmount.trim() !== "";

        try {
            const response = await fetch(`/api/booking/${bookingId}/additional-items`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    name: formData.get("name"),
                    price: Number(formData.get("price")),
                    quantity: Number(formData.get("quantity")),
                    paymentAmount,
                    paymentMode: formData.get("paymentMode"),
                    paymentDescription: formData.get("paymentDescription"),
                }),
            });
            const result: unknown = await response.json();

            if (!response.ok) {
                const apiError =
                    typeof result === "object" &&
                    result !== null &&
                    "error" in result &&
                    typeof result.error === "string"
                        ? result.error
                        : "Could not add the item. Please try again.";
                throw new Error(apiError);
            }

            form.reset();
            setIsOpen(false);
            setMessage(
                hasPayment
                    ? "Item added, payment recorded, and booking total updated."
                    : "Item added and booking total updated.",
            );
            router.refresh();
        } catch (submitError) {
            setError(
                submitError instanceof Error
                    ? submitError.message
                    : "Could not add the item. Please try again.",
            );
        } finally {
            setIsSubmitting(false);
        }
    }

    return (
        <div className="border-b border-slate-100 px-6 py-5">
            <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold text-slate-900">Additional items</h2>
                <button
                    aria-expanded={isOpen && canEdit}
                    aria-label={isOpen && canEdit ? "Close add item form" : "Add item to booking"}
                    className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-indigo-200 text-indigo-700 hover:bg-indigo-50 disabled:cursor-not-allowed disabled:opacity-50"
                    disabled={!canEdit || isSubmitting}
                    onClick={() => {
                        setIsOpen((open) => !open);
                        setError("");
                        setMessage("");
                    }}
                    title="Add item"
                    type="button"
                >
                    {isOpen && canEdit ? (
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

            {message ? (
                <p className="mt-3 text-sm text-emerald-700" role="status">{message}</p>
            ) : null}

            {isOpen && canEdit ? (
                <form className="mt-4 space-y-4 rounded-xl bg-slate-50 p-4" onSubmit={handleSubmit}>
                    {error ? (
                        <p className="text-sm text-red-700" role="alert">{error}</p>
                    ) : null}
                    <div className="grid gap-4 sm:grid-cols-3">
                        <label className="text-sm font-medium text-slate-700 sm:col-span-3">
                            Item name
                            <input
                                autoComplete="off"
                                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                                maxLength={100}
                                name="name"
                                required
                            />
                        </label>
                        <label className="text-sm font-medium text-slate-700">
                            Price (₹)
                            <input
                                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                                max={1_000_000}
                                min={0}
                                name="price"
                                required
                                step={1}
                                type="number"
                            />
                        </label>
                        <label className="text-sm font-medium text-slate-700">
                            Quantity
                            <input
                                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                                max={1_000}
                                min={1}
                                name="quantity"
                                required
                                step={1}
                                type="number"
                                defaultValue={1}
                            />
                        </label>
                    </div>
                    <fieldset className="mt-6 space-y-2">
                        <legend className="text-sm font-semibold text-slate-700">
                            Payment received (optional)
                        </legend>
                        <div className="space-y-3 rounded-lg border border-slate-200 bg-white p-3">
                            <p className="text-xs text-slate-500">
                                Leave the amount blank if no payment was received.
                            </p>
                            <div className="grid gap-4 sm:grid-cols-2">
                                <label className="text-sm font-medium text-slate-700">
                                    Amount paid (₹)
                                    <input
                                        autoComplete="off"
                                        className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                                        max={1_000_000}
                                        min={1}
                                        name="paymentAmount"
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
                                        {PAYMENTMODE.map((mode) => (
                                            <option key={mode} value={mode}>
                                                {mode === "UPI" ? "UPI" : "Cash"}
                                            </option>
                                        ))}
                                    </select>
                                </label>
                                <label className="text-sm font-medium text-slate-700 sm:col-span-2">
                                    Payment description (optional)
                                    <input
                                        className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                                        maxLength={500}
                                        name="paymentDescription"
                                    />
                                </label>
                            </div>
                        </div>
                    </fieldset>
                    <button
                        className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
                        disabled={isSubmitting}
                        type="submit"
                    >
                        {isSubmitting ? "Adding item..." : "Add item"}
                    </button>
                </form>
            ) : null}
        </div>
    );
}
