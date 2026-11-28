import { CreateBookingForm } from "@/components/staff/create-booking-form";

export default function BookingPage() {
    return (
        <main className="min-h-screen bg-slate-100 px-4 py-8 sm:px-6">
            <div className="mx-auto max-w-3xl space-y-8">
                <header>
                    <a
                        className="text-sm font-medium text-indigo-600 hover:text-indigo-700"
                        href="/staff"
                    >
                        ← Staff dashboard
                    </a>
                    <p className="mt-6 text-sm font-semibold uppercase tracking-widest text-indigo-600">
                        Staff
                    </p>
                    <h1 className="mt-2 text-3xl font-bold text-slate-900">Create booking</h1>
                    <p className="mt-2 text-slate-600">
                        Enter the customer and session details to create a booking.
                    </p>
                </header>
                <CreateBookingForm />
            </div>
        </main>
    );
}