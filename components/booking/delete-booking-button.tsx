"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

import { getApiError } from "@/components/admin/forms/admin-form-utils";

export function DeleteBookingButton({
    bookingId,
    disabled = false,
    returnTo = "/staff",
}: {
    bookingId: number;
    disabled?: boolean;
    returnTo?: string;
}) {
    const router = useRouter();
    const [isDeleting, setIsDeleting] = useState(false);
    const [error, setError] = useState("");

    async function deleteBooking() {
        const confirmed = window.confirm(
            "Delete this booking and all its payment records and additional items? This cannot be undone.",
        );

        if (!confirmed) {
            return;
        }

        setError("");
        setIsDeleting(true);

        try {
            const response = await fetch(`/api/booking/${bookingId}`, {
                method: "DELETE",
            });
            const result: unknown = await response.json();

            if (!response.ok) {
                throw new Error(getApiError(result));
            }

            router.replace(returnTo);
            router.refresh();
        } catch (deleteError) {
            setError(
                deleteError instanceof Error
                    ? deleteError.message
                    : "Could not delete the booking. Please try again.",
            );
        } finally {
            setIsDeleting(false);
        }
    }

    return (
        <div className="flex flex-col items-end">
            <button
                className="rounded-lg border border-red-200 px-3 py-2 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50"
                disabled={disabled || isDeleting}
                onClick={deleteBooking}
                type="button"
            >
                {isDeleting ? "Deleting..." : "Delete booking"}
            </button>
            {disabled ? (
                <p className="mt-2 max-w-xs text-right text-xs text-slate-500">
                    Paid bookings cannot be deleted.
                </p>
            ) : null}
            {error ? (
                <p className="mt-2 max-w-xs text-right text-xs text-red-700" role="alert">
                    {error}
                </p>
            ) : null}
        </div>
    );
}
