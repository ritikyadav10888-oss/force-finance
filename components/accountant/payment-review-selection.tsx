"use client";

import {
    createContext,
    type ReactNode,
    useContext,
    useState,
} from "react";
import { useRouter } from "next/navigation";

type PaymentReviewSelectionContextValue = {
    bookingId: number;
    selectedPaymentIds: number[];
    togglePayment: (paymentId: number, selected: boolean) => void;
    error: string | null;
    isProcessing: boolean;
    markSelectedPaymentsAsReviewed: () => Promise<void>;
};

const PaymentReviewSelectionContext =
    createContext<PaymentReviewSelectionContextValue | null>(null);

export function PaymentReviewSelectionProvider({
    bookingId,
    children,
}: {
    bookingId: number;
    children: ReactNode;
}) {
    const [selectedPaymentIds, setSelectedPaymentIds] = useState<number[]>([]);
    const [error, setError] = useState<string | null>(null);
    const [isProcessing, setIsProcessing] = useState(false);
    const router = useRouter();

    function togglePayment(paymentId: number, selected: boolean) {
        setSelectedPaymentIds((current) => (
            selected
                ? current.includes(paymentId) ? current : [...current, paymentId]
                : current.filter((id) => id !== paymentId)
        ));
        setError(null);
    }

    async function markSelectedPaymentsAsReviewed() {
        setError(null);
        setIsProcessing(true);

        try {
            const response = await fetch("/api/accountant/payments/review", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ bookingId, paymentIds: selectedPaymentIds }),
            });
            const result: unknown = await response.json();

            if (!response.ok) {
                const message =
                    typeof result === "object"
                    && result !== null
                    && "error" in result
                    && typeof result.error === "string"
                        ? result.error
                        : "Failed to process the selected payments.";
                throw new Error(message);
            }

            setSelectedPaymentIds([]);
            router.refresh();
        } catch (caughtError) {
            setError(
                caughtError instanceof Error
                    ? caughtError.message
                    : "Failed to process the selected payments.",
            );
        } finally {
            setIsProcessing(false);
        }
    }

    return (
        <PaymentReviewSelectionContext.Provider
            value={{
                bookingId,
                selectedPaymentIds,
                togglePayment,
                error,
                isProcessing,
                markSelectedPaymentsAsReviewed,
            }}
        >
            {children}
        </PaymentReviewSelectionContext.Provider>
    );
}

export function PaymentReviewAction() {
    const selection = useContext(PaymentReviewSelectionContext);

    if (!selection) {
        throw new Error("Payment review action must be inside its selection provider.");
    }

    return (
        <section
            aria-label="Process selected payments"
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-5 py-4 shadow-sm"
        >
            <div>
                <p className="text-sm font-medium text-slate-800">
                    {selection.selectedPaymentIds.length} payment
                    {selection.selectedPaymentIds.length === 1 ? "" : "s"} selected
                </p>
                {selection.error && (
                    <p aria-live="polite" className="mt-1 text-sm text-red-700">
                        {selection.error}
                    </p>
                )}
            </div>
            <button
                className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:bg-slate-300"
                disabled={
                    selection.selectedPaymentIds.length === 0 || selection.isProcessing
                }
                onClick={selection.markSelectedPaymentsAsReviewed}
                type="button"
            >
                {selection.isProcessing ? "Marking reviewed..." : "Mark reviewed"}
            </button>
        </section>
    );
}

export function PaymentReviewCheckbox({
    paymentId,
}: {
    paymentId: number;
}) {
    const selection = useContext(PaymentReviewSelectionContext);

    if (!selection) {
        throw new Error("Payment review checkbox must be inside its selection provider.");
    }

    return (
        <input
            aria-label={`Select payment record ${paymentId} for booking ${selection.bookingId}`}
            checked={selection.selectedPaymentIds.includes(paymentId)}
            className="size-4 accent-indigo-600"
            onChange={(event) => selection.togglePayment(paymentId, event.target.checked)}
            type="checkbox"
        />
    );
}
