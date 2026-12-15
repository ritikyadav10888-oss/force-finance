import { EditBookingPage } from "@/components/booking/edit-booking-page";

export default function StaffEditBookingPage({ params }: { params: Promise<{ id: string }> }) {
    return <EditBookingPage params={params} role="STAFF" />;
}
