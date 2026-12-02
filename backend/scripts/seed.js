import dotenv from "dotenv";
import mongoose from "mongoose";

import { connectDB } from "../lib/db.js";
import Product from "../models/product.model.js";
import User from "../models/user.model.js";

dotenv.config();

const assetBase = (process.env.CLIENT_URL || "http://localhost:5173").replace(/\/$/, "");
const image = (name) => `${assetBase}/${name}`;

const products = [
	["Charleston 3-Panel Entry", "exterior", 489, "Warm white", "A welcoming three-panel entry door with a weather-ready fiberglass skin.", "door-exterior.svg", true],
	["Modern Flush Entry", "exterior", 649, "Matte black", "A minimal flush slab for clean-lined façades and modern builds.", "door-exterior.svg", true],
	["Oakline 4-Panel", "interior", 279, "Natural oak", "Warm oak character with a classic four-panel profile.", "dashdoor-interior.webp", true],
	["Shadow Flat Panel", "interior", 219, "Ink black", "A smooth, paint-grade door that lets the room do the talking.", "door-interior.svg", false],
	["Vista Full-Lite", "glass", 579, "Clear low-E glass", "Full-lite glass for naturally bright rooms and connected spaces.", "door-glass.svg", true],
	["Clearview French Pair", "glass", 849, "Black frame", "A balanced French-door pair with a slim architectural frame.", "door-glass.svg", false],
	["SlideFold Patio System", "patio", 1890, "Bronze frame", "Smooth, wide-opening panels for indoor-outdoor living.", "dashdoor-patio.webp", true],
	["Lift & Slide Panel", "patio", 2240, "White frame", "A high-performance lift-and-slide system for expansive openings.", "door-patio.svg", false],
	["Railhouse Barn Door", "barn", 420, "Reclaimed oak", "A substantial timber door paired with a quiet steel rail.", "door-barn.svg", true],
	["Double Track Barn Set", "barn", 795, "Smoked walnut", "Two broad panels for flexible rooms and generous openings.", "door-barn.svg", false],
	["Storefront Pro 48", "commercial", 1180, "Anodized black", "A durable commercial storefront entry for high-traffic spaces.", "door-commercial.svg", true],
	["Aluminum Exit Door", "commercial", 690, "Clear anodized", "Code-conscious aluminum construction with dependable hardware.", "door-commercial.svg", false],
	["Matte Black Lever Set", "hardware", 86, "Matte black", "A clean lever set with a confident, easy-to-use grip.", "door-hardware.svg", true],
	["D-Handle Hardware Kit", "hardware", 124, "Brushed brass", "A complete pull-handle kit for statement entry doors.", "door-hardware.svg", false],
].map(([name, category, price, color, description, asset, isFeatured]) => ({
	name,
	category,
	price,
	color,
	description,
	image: image(asset),
	isFeatured,
}));

async function seedAdmin() {
	const email = (process.env.ADMIN_EMAIL || "admin@dashdoor.local").trim().toLowerCase();
	const password = process.env.ADMIN_PASSWORD || "DashDoor123!";
	const name = (process.env.ADMIN_NAME || "DashDoor Admin").trim();

	if (!process.env.ADMIN_PASSWORD) {
		if (process.env.NODE_ENV === "production") {
			throw new Error("ADMIN_PASSWORD is required when seeding in production");
		}
		console.warn("ADMIN_PASSWORD is not set; using the documented development-only password.");
	}

	let admin = await User.findOne({ email }).select("+password");
	if (!admin) {
		admin = await User.create({ name, email, password, role: "admin" });
		return { email: admin.email, created: true };
	}

	admin.name = name;
	admin.role = "admin";
	if (process.env.SEED_RESET_ADMIN_PASSWORD === "true") admin.password = password;
	await admin.save();
	return { email: admin.email, created: false };
}

async function seedProducts() {
	let created = 0;
	let updated = 0;
	for (const product of products) {
		const result = await Product.updateOne(
			{ name: product.name, category: product.category },
			{ $set: product },
			{ upsert: true, runValidators: true }
		);
		if (result.upsertedCount) created += 1;
		else updated += 1;
	}
	return { created, updated };
}

try {
	await connectDB();
	const [admin, catalog] = await Promise.all([seedAdmin(), seedProducts()]);
	console.log(`Admin ${admin.email}: ${admin.created ? "created" : "updated"}`);
	console.log(`Catalog: ${catalog.created} created, ${catalog.updated} updated`);
} catch (error) {
	console.error("Seed failed:", error.message);
	process.exitCode = 1;
} finally {
	await mongoose.connection.close().catch(() => null);
}
