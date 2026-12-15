import { EditBookingPage } from "@/components/booking/edit-booking-page";

export default function AdminEditBookingPage({ params }: { params: Promise<{ id: string }> }) {
    return <EditBookingPage params={params} role="ADMIN" />;
}
