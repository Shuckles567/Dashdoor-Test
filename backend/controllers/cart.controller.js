import { AppError, integerInRange, isObjectId } from "../lib/http.js";
import Product from "../models/product.model.js";
import User from "../models/user.model.js";

const serializeCart = (cartItems) =>
	cartItems.map((item) => ({ product: item.product, quantity: item.quantity }));

export const getCartProducts = async (req, res, next) => {
	try {
		const validItems = req.user.cartItems.filter((item) => item.product);
		const products = await Product.find({ _id: { $in: validItems.map((item) => item.product) } }).lean();
		const productMap = new Map(products.map((product) => [product._id.toString(), product]));

		const cartItems = validItems
			.map((item) => {
				const product = productMap.get(item.product.toString());
				return product ? { ...product, quantity: item.quantity } : null;
			})
			.filter(Boolean);

		res.json(cartItems);
	} catch (error) {
		next(error);
	}
};

export const addToCart = async (req, res, next) => {
	try {
		const productId = req.body?.productId;
		if (!isObjectId(productId)) throw new AppError(400, "productId is invalid");
		if (!(await Product.exists({ _id: productId }))) throw new AppError(404, "Product not found");

		let user = await User.findOneAndUpdate(
			{ _id: req.user._id, cartItems: { $elemMatch: { product: productId, quantity: { $lt: 99 } } } },
			{ $inc: { "cartItems.$.quantity": 1 } },
			{ new: true, runValidators: true }
		);

		if (!user) {
			user = await User.findOneAndUpdate(
				{ _id: req.user._id, "cartItems.product": { $ne: productId }, $expr: { $lt: [{ $size: "$cartItems" }, 100] } },
				{ $push: { cartItems: { product: productId, quantity: 1 } } },
				{ new: true, runValidators: true }
			);
		}

		if (!user) {
			const latest = await User.findById(req.user._id).select("cartItems");
			const existing = latest?.cartItems.find((item) => item.product?.toString() === productId);
			if (existing?.quantity >= 99) throw new AppError(400, "Cart quantity cannot exceed 99");
			throw new AppError(400, "Cart cannot contain more than 100 products");
		}

		res.json(serializeCart(user.cartItems));
	} catch (error) {
		next(error);
	}
};

export const removeAllFromCart = async (req, res, next) => {
	try {
		const productId = req.params.id || req.body?.productId;
		let update;
		if (productId === undefined) {
			update = { $set: { cartItems: [] } };
		} else {
			if (!isObjectId(productId)) throw new AppError(400, "productId is invalid");
			update = { $pull: { cartItems: { product: productId } } };
		}

		const user = await User.findByIdAndUpdate(req.user._id, update, { new: true, runValidators: true });
		res.json(serializeCart(user.cartItems));
	} catch (error) {
		next(error);
	}
};

export const updateQuantity = async (req, res, next) => {
	try {
		const { id: productId } = req.params;
		if (!isObjectId(productId)) throw new AppError(400, "Product id is invalid");
		const quantity = integerInRange(req.body?.quantity, "quantity", { min: 0, max: 99 });

		const update =
			quantity === 0
				? { $pull: { cartItems: { product: productId } } }
				: { $set: { "cartItems.$.quantity": quantity } };
		const query = quantity === 0 ? { _id: req.user._id, "cartItems.product": productId } : { _id: req.user._id, "cartItems.product": productId };
		const user = await User.findOneAndUpdate(query, update, { new: true, runValidators: true });

		if (!user) throw new AppError(404, "Product is not in the cart");
		res.json(serializeCart(user.cartItems));
	} catch (error) {
		next(error);
	}
};
