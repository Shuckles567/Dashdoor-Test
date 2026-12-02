import cloudinary from "../lib/cloudinary.js";
import { AppError, assert, isObjectId, moneyAmount, optionalString, requiredString } from "../lib/http.js";
import { redis } from "../lib/redis.js";
import Product from "../models/product.model.js";

const FEATURED_CACHE_KEY = "featured_products:v1";
const FEATURED_CACHE_TTL_SECONDS = 5 * 60;

const cacheFeaturedProducts = async (products) => {
	try {
		await redis.set(FEATURED_CACHE_KEY, JSON.stringify(products), "EX", FEATURED_CACHE_TTL_SECONDS);
	} catch (error) {
		console.warn("Could not update featured-products cache:", error.message);
	}
};

const invalidateFeaturedProducts = async () => {
	try {
		await redis.del(FEATURED_CACHE_KEY);
	} catch (error) {
		console.warn("Could not invalidate featured-products cache:", error.message);
	}
};

const validateImage = (value) => {
	const image = requiredString(value, "image", { max: 10 * 1024 * 1024 });
	if (image.startsWith("data:")) {
		assert(/^data:image\/(?:png|jpe?g|webp|gif);base64,/i.test(image), 400, "image data URI is not supported");
		return image;
	}

	let url;
	try {
		url = new URL(image);
	} catch (_error) {
		throw new AppError(400, "image must be an HTTPS URL or supported image data URI");
	}
	assert(url.protocol === "https:", 400, "image URL must use HTTPS");
	return image;
};

export const getAllProducts = async (_req, res, next) => {
	try {
		const products = await Product.find({}).sort({ createdAt: -1 }).lean();
		res.json({ products });
	} catch (error) {
		next(error);
	}
};

export const getFeaturedProducts = async (_req, res, next) => {
	try {
		try {
			const cached = await redis.get(FEATURED_CACHE_KEY);
			if (cached) {
				try {
					return res.json(JSON.parse(cached));
				} catch (_error) {
					await redis.del(FEATURED_CACHE_KEY);
				}
			}
		} catch (error) {
			console.warn("Featured-products cache unavailable:", error.message);
		}

		const featuredProducts = await Product.find({ isFeatured: true }).sort({ createdAt: -1 }).lean();
		await cacheFeaturedProducts(featuredProducts);
		res.json(featuredProducts);
	} catch (error) {
		next(error);
	}
};

export const createProduct = async (req, res, next) => {
	try {
		const name = requiredString(req.body?.name, "name", { min: 2, max: 160 });
		const description = requiredString(req.body?.description, "description", { min: 10, max: 5000 });
		const price = moneyAmount(req.body?.price);
		const category = requiredString(req.body?.category, "category", {
			max: 80,
			normalize: (value) => value.toLowerCase(),
		});
		const color = optionalString(req.body?.color, "color", { max: 80 });
		const image = validateImage(req.body?.image);

		const uploaded = await cloudinary.uploader.upload(image, {
			folder: "products",
			resource_type: "image",
		});
		const product = await Product.create({
			name,
			description,
			price,
			image: uploaded.secure_url,
			imagePublicId: uploaded.public_id,
			category,
			color,
		});

		res.status(201).json(product);
	} catch (error) {
		next(error);
	}
};

export const deleteProduct = async (req, res, next) => {
	try {
		if (!isObjectId(req.params.id)) throw new AppError(400, "Product id is invalid");
		const product = await Product.findByIdAndDelete(req.params.id).select("+imagePublicId");
		if (!product) throw new AppError(404, "Product not found");

		await invalidateFeaturedProducts();
		if (product.imagePublicId) {
			cloudinary.uploader.destroy(product.imagePublicId).catch((error) => {
				console.warn("Could not delete product image from Cloudinary:", error.message);
			});
		}

		res.json({ message: "Product deleted successfully" });
	} catch (error) {
		next(error);
	}
};

export const getRecommendedProducts = async (req, res, next) => {
	try {
		const requestedLimit = Number(req.query.limit ?? 4);
		const limit = Number.isInteger(requestedLimit) ? Math.min(Math.max(requestedLimit, 1), 12) : 4;
		const products = await Product.aggregate([
			{ $sample: { size: limit } },
			{ $project: { _id: 1, name: 1, description: 1, image: 1, price: 1, category: 1, color: 1, isFeatured: 1 } },
		]);
		res.json(products);
	} catch (error) {
		next(error);
	}
};

export const getProductsByCategory = async (req, res, next) => {
	try {
		const category = requiredString(req.params.category, "category", {
			max: 80,
			normalize: (value) => value.toLowerCase(),
		});
		const products = await Product.find({ category }).sort({ createdAt: -1 }).lean();
		res.json({ products });
	} catch (error) {
		next(error);
	}
};

export const toggleFeaturedProduct = async (req, res, next) => {
	try {
		if (!isObjectId(req.params.id)) throw new AppError(400, "Product id is invalid");
		const product = await Product.findById(req.params.id);
		if (!product) throw new AppError(404, "Product not found");

		if (req.body?.isFeatured === undefined) {
			product.isFeatured = !product.isFeatured;
		} else {
			assert(typeof req.body.isFeatured === "boolean", 400, "isFeatured must be a boolean");
			product.isFeatured = req.body.isFeatured;
		}
		await product.save();
		await invalidateFeaturedProducts();
		res.json(product);
	} catch (error) {
		next(error);
	}
};
