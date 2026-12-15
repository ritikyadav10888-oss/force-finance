import "dotenv/config";

import { and, eq } from "drizzle-orm";

import { db } from "../db";
import { additionalStuffs } from "../db/model/additionalStuff.model";
import { bookings } from "../db/model/booking.model";
import { bookingTurfPlatforms } from "../db/model/bookingTurfPlatform.model";
import { AVAILABLEPLATFORMS, PAYMENTMODE, USER_ROLES } from "../db/model/constants";
import { paymentRecords } from "../db/model/paymentRecords.model";
import { turf } from "../db/model/turf.model";
import { turfPlatform } from "../db/model/turfPlatform.model";
import { users } from "../db/model/user.model";
import { hashPassword } from "../lib/auth/password";

const DEMO_PASSWORD = "Demo12345!";

function localDateOffset(daysFromToday: number): string {
    const date = new Date();
    date.setDate(date.getDate() + daysFromToday);
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
}

async function getOrCreateTurf(
    transaction: Parameters<Parameters<typeof db.transaction>[0]>[0],
    name: string,
    address: string,
): Promise<number> {
    const existing = await transaction
        .select({ id: turf.id })
        .from(turf)
        .where(eq(turf.name, name))
        .get();

    if (existing) return existing.id;

    const created = await transaction
        .insert(turf)
        .values({ name, address })
        .returning({ id: turf.id })
        .get();

    if (!created) throw new Error(`Failed to create turf "${name}".`);
    return created.id;
}

async function getOrCreateGround(
    transaction: Parameters<Parameters<typeof db.transaction>[0]>[0],
    name: string,
    turfId: number,
): Promise<number> {
    const existing = await transaction
        .select({ id: turfPlatform.id })
        .from(turfPlatform)
        .where(and(eq(turfPlatform.name, name), eq(turfPlatform.turfId, turfId)))
        .get();

    if (existing) return existing.id;

    const created = await transaction
        .insert(turfPlatform)
        .values({ name, turfId })
        .returning({ id: turfPlatform.id })
        .get();

    if (!created) throw new Error(`Failed to create ground "${name}".`);
    return created.id;
}

async function getOrCreateUser(
    transaction: Parameters<Parameters<typeof db.transaction>[0]>[0],
    input: {
        username: string;
        passwordHash: string;
        role: (typeof USER_ROLES)[number];
        turfId: number | null;
    },
): Promise<number> {
    const existing = await transaction
        .select({ id: users.id, role: users.role, turfId: users.turfId })
        .from(users)
        .where(eq(users.username, input.username))
        .get();

    if (existing) {
        if (existing.role !== input.role) {
            throw new Error(`Existing "${input.username}" account has an unexpected role.`);
        }

        if (input.role === "STAFF" && existing.turfId !== input.turfId) {
            if (existing.turfId !== null) {
                throw new Error(`Existing "${input.username}" account is assigned to another turf.`);
            }

            await transaction
                .update(users)
                .set({ turfId: input.turfId })
                .where(eq(users.id, existing.id))
                .run();
        }

        return existing.id;
    }

    const created = await transaction
        .insert(users)
        .values({
            username: input.username,
            password: input.passwordHash,
            role: input.role,
            turfId: input.turfId,
        })
        .returning({ id: users.id })
        .get();

    if (!created) throw new Error(`Failed to create user "${input.username}".`);
    return created.id;
}

async function getOrCreateBooking(
    transaction: Parameters<Parameters<typeof db.transaction>[0]>[0],
    input: {
        turfId: number;
        groundId: number;
        userId: number;
        name: string;
        contactNumber: string;
        date: string;
        startTime: string;
        endTime: string;
        total: number;
        platform: (typeof AVAILABLEPLATFORMS)[number];
    },
): Promise<number> {
    const existing = await transaction
        .select({ id: bookings.id })
        .from(bookings)
        .where(
            and(
                eq(bookings.turfId, input.turfId),
                eq(bookings.userId, input.userId),
                eq(bookings.contactNumber, input.contactNumber),
                eq(bookings.startTime, input.startTime),
                eq(bookings.name, input.name),
            ),
        )
        .get();

    if (existing) return existing.id;

    const created = await transaction
        .insert(bookings)
        .values({
            turfId: input.turfId,
            userId: input.userId,
            name: input.name,
            contactNumber: input.contactNumber,
            date: input.date,
            startTime: input.startTime,
            endTime: input.endTime,
            total: input.total,
            totalAmountPaid: 0,
            paymentStatus: "PENDING",
            platform: input.platform,
        })
        .returning({ id: bookings.id })
        .get();

    if (!created) throw new Error(`Failed to create booking for "${input.name}".`);
    await transaction
        .insert(bookingTurfPlatforms)
        .values({ bookingId: created.id, turfPlatformId: input.groundId })
        .run();
    return created.id;
}

async function ensureAdditionalItem(
    transaction: Parameters<Parameters<typeof db.transaction>[0]>[0],
    bookingId: number,
    item: { name: string; price: number; quantity: number },
): Promise<void> {
    const existing = await transaction
        .select({ bookingId: additionalStuffs.bookingId })
        .from(additionalStuffs)
        .where(
            and(
                eq(additionalStuffs.bookingId, bookingId),
                eq(additionalStuffs.name, item.name),
            ),
        )
        .get();

    if (existing) return;

    await transaction.insert(additionalStuffs).values({ bookingId, ...item }).run();
    const booking = await transaction
        .select({
            total: bookings.total,
            totalAmountPaid: bookings.totalAmountPaid,
        })
        .from(bookings)
        .where(eq(bookings.id, bookingId))
        .get();

    if (!booking) throw new Error(`Booking ${bookingId} was not found after adding an item.`);

    const updatedTotal = booking.total + item.price * item.quantity;
    await transaction
        .update(bookings)
        .set({
            total: updatedTotal,
            paymentStatus:
                (booking.totalAmountPaid ?? 0) >= updatedTotal ? "PAID" : "PENDING",
        })
        .where(eq(bookings.id, bookingId))
        .run();
}

async function ensurePayment(
    transaction: Parameters<Parameters<typeof db.transaction>[0]>[0],
    bookingId: number,
    payment: {
        amount: number;
        paymentMode: (typeof PAYMENTMODE)[number];
        paymentDescription: string;
    },
): Promise<void> {
    const existing = await transaction
        .select({ bookingId: paymentRecords.bookingId })
        .from(paymentRecords)
        .where(
            and(
                eq(paymentRecords.bookingId, bookingId),
                eq(paymentRecords.amount, payment.amount),
                eq(paymentRecords.paymentMode, payment.paymentMode),
                eq(paymentRecords.paymentDescription, payment.paymentDescription),
            ),
        )
        .get();

    if (!existing) {
        await transaction.insert(paymentRecords).values({ bookingId, ...payment }).run();
    }

    const records = await transaction
        .select({ amount: paymentRecords.amount })
        .from(paymentRecords)
        .where(eq(paymentRecords.bookingId, bookingId))
        .all();
    const totalAmountPaid = records.reduce((sum, record) => sum + record.amount, 0);
    const booking = await transaction
        .select({ total: bookings.total })
        .from(bookings)
        .where(eq(bookings.id, bookingId))
        .get();

    if (!booking) throw new Error(`Booking ${bookingId} was not found after seeding.`);

    await transaction
        .update(bookings)
        .set({
            totalAmountPaid,
            paymentStatus: totalAmountPaid >= booking.total ? "PAID" : "PENDING",
        })
        .where(eq(bookings.id, bookingId))
        .run();
}

async function main() {
    if (process.env.NODE_ENV === "production") {
        throw new Error("Refusing to seed demo data in production.");
    }

    const passwordHash = await hashPassword(DEMO_PASSWORD);
    const result = await db.transaction(async (transaction) => {
        const northTurfId = await getOrCreateTurf(
            transaction,
            "Seed Demo North Turf",
            "100 Sample Street, North District",
        );
        const southTurfId = await getOrCreateTurf(
            transaction,
            "Seed Demo South Turf",
            "200 Example Avenue, South District",
        );
        const northGroundId = await getOrCreateGround(transaction, "North Court 1", northTurfId);
        const southGroundId = await getOrCreateGround(transaction, "South Court 1", southTurfId);
        await getOrCreateUser(transaction, {
            username: "seed_admin",
            passwordHash,
            role: "ADMIN",
            turfId: null,
        });
        const northStaffId = await getOrCreateUser(transaction, {
            username: "seed_staff_north",
            passwordHash,
            role: "STAFF",
            turfId: northTurfId,
        });
        const southStaffId = await getOrCreateUser(transaction, {
            username: "seed_staff_south",
            passwordHash,
            role: "STAFF",
            turfId: southTurfId,
        });
        await getOrCreateUser(transaction, {
            username: "seed_accountant",
            passwordHash,
            role: "ACCOUNTANT",
            turfId: null,
        });

        const paidBookingId = await getOrCreateBooking(transaction, {
            turfId: northTurfId,
            groundId: northGroundId,
            userId: northStaffId,
            name: "Demo Paid Customer",
            contactNumber: "9000000001",
            date: localDateOffset(1),
            startTime: "18:00",
            endTime: "19:00",
            total: 2800,
            platform: "GROUNDS",
        });
        await ensureAdditionalItem(transaction, paidBookingId, {
            name: "Seed Demo Balls",
            price: 200,
            quantity: 1,
        });
        await ensurePayment(transaction, paidBookingId, {
            amount: 3000,
            paymentMode: "UPI",
            paymentDescription: "Seed demo paid booking",
        });

        const partialBookingId = await getOrCreateBooking(transaction, {
            turfId: northTurfId,
            groundId: northGroundId,
            userId: northStaffId,
            name: "Demo Partial Payment Customer",
            contactNumber: "9000000002",
            date: localDateOffset(2),
            startTime: "19:00",
            endTime: "20:30",
            total: 3700,
            platform: "PLAYO",
        });
        await ensureAdditionalItem(transaction, partialBookingId, {
            name: "Seed Demo Water",
            price: 100,
            quantity: 2,
        });
        await ensurePayment(transaction, partialBookingId, {
            amount: 1500,
            paymentMode: "CASH",
            paymentDescription: "Seed demo partial payment",
        });

        const pendingBookingId = await getOrCreateBooking(transaction, {
            turfId: southTurfId,
            groundId: southGroundId,
            userId: southStaffId,
            name: "Demo Unpaid Customer",
            contactNumber: "9000000003",
            date: localDateOffset(3),
            startTime: "17:30",
            endTime: "19:00",
            total: 1800,
            platform: "DISTRICT",
        });
        return {
            turfs: 2,
            grounds: 2,
            users: 4,
            bookings: [paidBookingId, partialBookingId, pendingBookingId],
        };
    });

    console.log("Demo data is ready (existing seed records were reused).");
    console.log(`Created or reused: ${result.turfs} turfs, ${result.grounds} grounds, ${result.users} users, ${result.bookings.length} bookings.`);
    console.log("Demo users: seed_admin, seed_staff_north, seed_staff_south, seed_accountant");
    console.log(`Shared demo password: ${DEMO_PASSWORD}`);
    console.log("Use only in a local development database and change the demo passwords before exposing the app.");
}

main()
    .catch((error: unknown) => {
        console.error("Failed to seed demo data:", error instanceof Error ? error.message : error);
        process.exitCode = 1;
    })
    .finally(() => {
        db.$client.close();
    });
