import Order from "../models/order.model.js";
import Product from "../models/product.model.js";
import User from "../models/user.model.js";

const paidOrderFilter = { $or: [{ status: "paid" }, { status: { $exists: false } }] };

export const getAnalyticsData = async () => {
	const [totalUsers, totalProducts, salesData] = await Promise.all([
		User.countDocuments(),
		Product.countDocuments(),
		Order.aggregate([
			{ $match: paidOrderFilter },
			{
				$group: {
					_id: null,
					totalSales: { $sum: 1 },
					totalRevenue: { $sum: "$totalAmount" },
				},
			},
		]),
	]);

	const { totalSales, totalRevenue } = salesData[0] || { totalSales: 0, totalRevenue: 0 };
	return { users: totalUsers, products: totalProducts, totalSales, totalRevenue };
};

export const getDailySalesData = async (startDate, endDateExclusive) => {
	const dailySalesData = await Order.aggregate([
		{ $match: paidOrderFilter },
		{ $project: { totalAmount: 1, saleDate: { $ifNull: ["$paidAt", "$createdAt"] } } },
		{ $match: { saleDate: { $gte: startDate, $lt: endDateExclusive } } },
		{
			$group: {
				_id: { $dateToString: { format: "%Y-%m-%d", date: "$saleDate", timezone: "UTC" } },
				sales: { $sum: 1 },
				revenue: { $sum: "$totalAmount" },
			},
		},
		{ $sort: { _id: 1 } },
	]);

	const byDate = new Map(dailySalesData.map((item) => [item._id, item]));
	return getDatesInRange(startDate, endDateExclusive).map((date) => ({
		date,
		sales: byDate.get(date)?.sales || 0,
		revenue: byDate.get(date)?.revenue || 0,
	}));
};

function getDatesInRange(startDate, endDateExclusive) {
	const dates = [];
	const currentDate = new Date(startDate);
	while (currentDate < endDateExclusive) {
		dates.push(currentDate.toISOString().slice(0, 10));
		currentDate.setUTCDate(currentDate.getUTCDate() + 1);
	}
	return dates;
}
