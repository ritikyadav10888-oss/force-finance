CREATE TABLE `stuff_purchase` (
	`booking_id` integer NOT NULL,
	`name` text NOT NULL,
	`price` integer NOT NULL,
	`quantity` integer NOT NULL,
	FOREIGN KEY (`booking_id`) REFERENCES `bookings`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `bookings` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`turf_id` integer,
	`date` text NOT NULL,
	`start_time` text NOT NULL,
	`end_time` text NOT NULL,
	`user_id` integer NOT NULL,
	`name` text NOT NULL,
	`contact_number` text NOT NULL,
	`total` integer NOT NULL,
	`total_amount_paid` integer DEFAULT 0,
	`payment_status` text DEFAULT 'PENDING',
	`booking_from` text DEFAULT 'GOUNDS',
	FOREIGN KEY (`turf_id`) REFERENCES `tuf`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `booking_turf_platforms` (
	`booking_id` integer NOT NULL,
	`turf_platform_id` integer,
	PRIMARY KEY(`booking_id`, `turf_platform_id`),
	FOREIGN KEY (`booking_id`) REFERENCES `bookings`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`turf_platform_id`) REFERENCES `tufPlatform`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE TABLE `users` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`password` text NOT NULL,
	`role` text DEFAULT 'STAFF' NOT NULL,
	`createdAt` integer NOT NULL,
	`turf_id` integer,
	FOREIGN KEY (`turf_id`) REFERENCES `tuf`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX `users_name_unique` ON `users` (`name`);--> statement-breakpoint
CREATE TABLE `paymentRecords` (
	`booking_id` integer NOT NULL,
	`amount` integer DEFAULT 0 NOT NULL,
	`paymentMode` text NOT NULL,
	`payment_description` text,
	`accountant_review_status` text DEFAULT 'PENDING_REVIEW' NOT NULL,
	FOREIGN KEY (`booking_id`) REFERENCES `bookings`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `tufPlatform` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`platform_type` text DEFAULT 'CRICKET' NOT NULL,
	`turf_id` integer,
	FOREIGN KEY (`turf_id`) REFERENCES `tuf`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `tuf` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text,
	`address` text
);
--> statement-breakpoint
CREATE UNIQUE INDEX `tuf_name_unique` ON `tuf` (`name`);