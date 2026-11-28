import "dotenv/config";

import { emitKeypressEvents, type Key } from "node:readline";
import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";

import { eq } from "drizzle-orm";
import { z } from "zod";

import { db } from "../db";
import { USER_ROLES } from "../db/model/constants";
import { users } from "../db/model/user.model";
import { hashPassword } from "../lib/auth/password";

const userInputSchema = z.object({
    username: z.string().trim().min(1, "Username is required").max(100),
    password: z.string().min(8, "Password must be at least 8 characters"),
    role: z.enum(USER_ROLES),
});

function ask(question: string): Promise<string> {
    const prompt = createInterface({ input: stdin, output: stdout });
    return prompt.question(question).finally(() => prompt.close());
}

function askForPassword(): Promise<string> {
    if (!stdin.isTTY || !stdout.isTTY) {
        return Promise.reject(
            new Error("Run this script in an interactive terminal to enter the password securely."),
        );
    }

    emitKeypressEvents(stdin);
    stdin.setRawMode(true);
    stdin.resume();
    stdout.write("Password (input hidden): ");

    return new Promise((resolve, reject) => {
        let password = "";

        const finish = (error?: Error) => {
            stdin.off("keypress", onKeypress);
            stdin.setRawMode(false);
            stdout.write("\n");
            if (error) {
                reject(error);
            } else {
                resolve(password);
            }
        };

        const onKeypress = (character: string, key: Key) => {
            if (key.ctrl && key.name === "c") {
                finish(new Error("User creation cancelled."));
            } else if (key.name === "return" || key.name === "enter") {
                finish();
            } else if (key.name === "backspace") {
                password = password.slice(0, -1);
            } else if (character && !key.ctrl && character >= " ") {
                password += character;
            }
        };

        stdin.on("keypress", onKeypress);
    });
}

function isUniqueConstraintError(error: unknown): boolean {
    return (
        typeof error === "object" &&
        error !== null &&
        "code" in error &&
        error.code === "SQLITE_CONSTRAINT_UNIQUE"
    );
}

async function main() {
    try {
        const username = (await ask("Username: ")).trim();
        const roleInput = (await ask("Role (ADMIN/ACCOUNTANT/STAFF) [STAFF]: ")).trim().toUpperCase();
        const password = await askForPassword();

        const validation = userInputSchema.safeParse({
            username,
            password,
            role: roleInput || "STAFF",
        });

        if (!validation.success) {
            throw new Error(validation.error.issues.map((issue) => issue.message).join("\n"));
        }

        if (Buffer.byteLength(validation.data.password, "utf8") > 72) {
            throw new Error("Password must be no more than 72 bytes.");
        }

        const existingUser = await db
            .select({ id: users.id })
            .from(users)
            .where(eq(users.username, validation.data.username))
            .get();

        if (existingUser) {
            throw new Error(`Username "${validation.data.username}" already exists.`);
        }

        const [createdUser] = await db
            .insert(users)
            .values({
                username: validation.data.username,
                password: await hashPassword(validation.data.password),
                role: validation.data.role,
            })
            .returning({
                id: users.id,
                username: users.username,
                role: users.role,
            });

        if (!createdUser) {
            throw new Error("The database did not return the created user.");
        }

        console.log(
            `Created ${createdUser.role.toLowerCase()} user "${createdUser.username}" (id: ${createdUser.id}).`,
        );
    } catch (error) {
        const message = isUniqueConstraintError(error)
            ? "That username already exists."
            : error instanceof Error
              ? error.message
              : "User creation failed.";
        console.error(`Error: ${message}`);
        process.exitCode = 1;
    } finally {
        db.$client.close();
    }
}

void main();
