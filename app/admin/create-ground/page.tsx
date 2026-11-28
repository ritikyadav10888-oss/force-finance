import { AdminFormPage } from "@/components/admin/admin-form-page";
import { CreateGroundForm } from "@/components/admin/forms/create-ground-form";
import { getCurrentUserForRole } from "@/lib/auth/current-user";
import { Suspense } from "react";

export default function CreateGroundPage() {
    return (
        <Suspense fallback={<div>Loading admin page...</div>}>
            <CreateGroundPageContent />
        </Suspense>
    );
}

async function CreateGroundPageContent() {
    await getCurrentUserForRole("ADMIN");

    return (
        <AdminFormPage
            description="Add a ground or platform. It will be listed as unassigned."
            title="Create turf ground"
        >
            <CreateGroundForm />
        </AdminFormPage>
    );
}
