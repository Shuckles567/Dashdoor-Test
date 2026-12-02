import cookieParser from "cookie-parser";
import dotenv from "dotenv";
import express from "express";
import path from "path";
import { fileURLToPath } from "url";

import { stripeWebhook } from "./controllers/payment.controller.js";
import { connectDB } from "./lib/db.js";
import {
	apiNotFound,
	enforceTrustedOrigin,
	errorHandler,
	requestContext,
	securityHeaders,
} from "./middleware/error.middleware.js";
import analyticsRoutes from "./routes/analytics.route.js";
import authRoutes from "./routes/auth.route.js";
import cartRoutes from "./routes/cart.route.js";
import couponRoutes from "./routes/coupon.route.js";
import giftCardRoutes from "./routes/giftCard.route.js";
import paymentRoutes from "./routes/payment.route.js";
import productRoutes from "./routes/product.route.js";

dotenv.config();

const app = express();
const PORT = Number(process.env.PORT) || 5000;
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const frontendDist = path.resolve(__dirname, "../frontend/dist");

const allowedOrigins = new Set(
	[process.env.CLIENT_URL, process.env.ADDITIONAL_CLIENT_URL]
		.filter(Boolean)
		.flatMap((value) => value.split(","))
		.map((value) => value.trim().replace(/\/$/, ""))
);

const cors = (req, res, next) => {
	const origin = req.get("origin")?.replace(/\/$/, "");
	if (origin && allowedOrigins.has(origin)) {
		res.setHeader("Access-Control-Allow-Origin", origin);
		res.setHeader("Access-Control-Allow-Credentials", "true");
		res.setHeader("Vary", "Origin");
		res.setHeader("Access-Control-Allow-Headers", "Content-Type, Idempotency-Key, X-Request-Id");
		res.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS");
	}
	if (req.method === "OPTIONS") return res.sendStatus(origin && allowedOrigins.has(origin) ? 204 : 403);
	return next();
};

app.disable("x-powered-by");
app.set("trust proxy", 1);
app.use(requestContext);
app.use(securityHeaders);
app.use(cors);

// Stripe requires the exact raw request bytes for webhook signature verification.
app.post("/api/payments/webhook", express.raw({ type: "application/json" }), stripeWebhook);

app.use(express.json({ limit: "10mb" }));
app.use(cookieParser());
app.use("/api", enforceTrustedOrigin);

app.get("/api/health", (_req, res) => res.json({ status: "ok", service: "dashdoor-api" }));
app.use("/api/auth", authRoutes);
app.use("/api/products", productRoutes);
app.use("/api/cart", cartRoutes);
app.use("/api/coupons", couponRoutes);
app.use("/api/gift-cards", giftCardRoutes);
app.use("/api/payments", paymentRoutes);
app.use("/api/analytics", analyticsRoutes);
app.use("/api", apiNotFound);

if (process.env.NODE_ENV === "production") {
	app.use(express.static(frontendDist, { maxAge: "1h" }));
	app.get("*", (_req, res) => res.sendFile(path.join(frontendDist, "index.html")));
}

app.use(errorHandler);

const start = async () => {
	await connectDB();
	app.listen(PORT, () => console.log(`DashDoor is running on http://localhost:${PORT}`));
};

start().catch((error) => {
	console.error("DashDoor failed to start:", error.message);
	process.exit(1);
});

export default app;
