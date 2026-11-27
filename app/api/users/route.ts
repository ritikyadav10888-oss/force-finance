import { createHash, timingSafeEqual } from "node:crypto";

import { eq } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/db";
import { users } from "@/db/model/user.model";
import { USER_ROLES } from "@/db/model/constants";
import { hashPassword } from "@/lib/auth/password";

const createUserSchema = z.object({
  username: z.string().trim().min(1).max(100),
  password: z.string().min(8).max(72),
  role: z.enum(USER_ROLES).default("STAFF"),
});

function hasAdminAccess(request: Request, adminApiKey: string): boolean {
  const authorization = request.headers.get("authorization");
  const match = authorization?.match(/^Bearer\s+(.+)$/i);

  if (!match) {
    return false;
  }

  const providedKeyHash = createHash("sha256").update(match[1]).digest();
  const configuredKeyHash = createHash("sha256").update(adminApiKey).digest();

  return timingSafeEqual(providedKeyHash, configuredKeyHash);
}

function isUniqueConstraintError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    typeof error.code === "string" &&
    error.code === "SQLITE_CONSTRAINT_UNIQUE"
  );
}

export async function POST(request: Request) {
  const adminApiKey = process.env.USER_ADMIN_API_KEY;

  if (!adminApiKey) {
    return Response.json(
      { error: "User account creation is not configured." },
      { status: 503 },
    );
  }

  if (!hasAdminAccess(request, adminApiKey)) {
    return Response.json({ error: "Unauthorized." }, { status: 401 });
  }

  let body: unknown;

  try {
    body = await request.json();
  } catch (error) {
    if (error instanceof SyntaxError) {
      return Response.json({ error: "Request body must be valid JSON." }, { status: 400 });
    }

    throw error;
  }

  const validation = createUserSchema.safeParse(body);

  if (!validation.success) {
    return Response.json(
      {
        error: "Invalid user details.",
        details: validation.error.issues.map((issue) => ({
          field: issue.path.join("."),
          message: issue.message,
        })),
      },
      { status: 400 },
    );
  }

  if (Buffer.byteLength(validation.data.password, "utf8") > 72) {
    return Response.json(
      { error: "Password must be no more than 72 bytes." },
      { status: 400 },
    );
  }

  try {
    const hashedPassword = await hashPassword(validation.data.password);
    const existingUser = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.username, validation.data.username))
      .get();

    if (existingUser) {
      return Response.json({ error: "Username is already taken." }, { status: 409 });
    }

    const [createdUser] = await db
      .insert(users)
      .values({
        username: validation.data.username,
        password: hashedPassword,
        role: validation.data.role,
      })
      .returning({
        id: users.id,
        username: users.username,
        role: users.role,
        createdAt: users.createdAt,
      });

    if (!createdUser) {
      throw new Error("User insert returned no row.");
    }

    return Response.json({ user: createdUser }, { status: 201 });
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      return Response.json({ error: "Username is already taken." }, { status: 409 });
    }

    console.error("Failed to create user:", error);
    return Response.json({ error: "Failed to create user." }, { status: 500 });
  }
}