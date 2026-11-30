import { BookingDetailsPage } from "@/components/booking/booking-details-page";
import { Suspense } from "react";

export default function StaffBookingDetailsPage({
    params,
}: {
    params: Promise<{ id: string }>;
}) {
    return (
        <Suspense fallback={<BookingDetailsLoading />}>
            <StaffBookingDetails params={params} />
        </Suspense>
    );
}

async function StaffBookingDetails({
    params,
}: {
    params: Promise<{ id: string }>;
}) {
    const { id } = await params;
    return <BookingDetailsPage bookingId={id} role="STAFF" />;
}

function BookingDetailsLoading() {
    return (
        <main className="flex min-h-screen items-center justify-center bg-slate-100 px-4">
            <p className="text-sm text-slate-600">Loading booking details...</p>
        </main>
    );
}
