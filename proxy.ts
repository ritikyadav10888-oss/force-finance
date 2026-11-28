import { jwtVerify } from "jose";
import { NextResponse, type NextRequest } from "next/server";

const SESSION_COOKIE_NAME = "session";
const JWT_SECRET = process.env.JWT_SECRET;
const JWT_KEY = JWT_SECRET ? new TextEncoder().encode(JWT_SECRET) : null;

export async function proxy(request: NextRequest) {
    const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;

    if (!token || !JWT_KEY) {
        return NextResponse.next();
    }

    try {
        const { payload } = await jwtVerify(token, JWT_KEY, {
            algorithms: ["HS256"],
        });

        if (!payload.sub || !/^[1-9]\d*$/.test(payload.sub)) {
            return NextResponse.next();
        }

        if (payload.role === "ADMIN") {
            return NextResponse.redirect(new URL("/admin", request.url));
        }

        if (payload.role === "ACCOUNTANT") {
            return NextResponse.redirect(new URL("/accountant", request.url));
        }

        if (payload.role === "STAFF") {
            return NextResponse.redirect(new URL("/staff", request.url));
        }

        return NextResponse.next();
    } catch {
        return NextResponse.next();
    }
}

export const config = {
    matcher: ["/"],
};
