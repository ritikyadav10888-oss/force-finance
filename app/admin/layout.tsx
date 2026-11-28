import type { ReactNode } from "react";

import { RoleProtectedLayout } from "@/components/auth/role-protected-layout";

export default function AdminLayout({ children }: { children: ReactNode }) {
    return <RoleProtectedLayout role="ADMIN">{children}</RoleProtectedLayout>;
}
