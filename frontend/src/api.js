const API_BASE_URL = (import.meta.env.VITE_API_URL || "/api").replace(/\/$/, "");

let refreshPromise = null;

async function parseResponse(response) {
	if (response.status === 204) return null;
	const contentType = response.headers.get("content-type") || "";
	if (contentType.includes("application/json")) return response.json();
	return { message: await response.text() };
}

async function refreshAccessToken() {
	if (!refreshPromise) {
		refreshPromise = fetch(`${API_BASE_URL}/auth/refresh-token`, {
			method: "POST",
			credentials: "include",
		}).finally(() => {
			refreshPromise = null;
		});
	}

	const response = await refreshPromise;
	if (!response.ok) throw new Error("Your session has expired. Please sign in again.");
}

export async function apiRequest(path, options = {}, allowRefresh = true) {
	const headers = new Headers(options.headers || {});
	if (options.body && !(options.body instanceof FormData) && !headers.has("Content-Type")) {
		headers.set("Content-Type", "application/json");
	}

	const response = await fetch(`${API_BASE_URL}${path}`, {
		credentials: "include",
		...options,
		headers,
	});

	const refreshBlocked = ["/auth/login", "/auth/signup", "/auth/refresh-token"].includes(path);
	if (response.status === 401 && allowRefresh && !refreshBlocked) {
		await refreshAccessToken();
		return apiRequest(path, options, false);
	}

	const body = await parseResponse(response);
	if (!response.ok) {
		const error = new Error(body?.message || body?.error || `Request failed with status ${response.status}`);
		error.status = response.status;
		error.details = body;
		throw error;
	}

	return body;
}

const jsonBody = (payload) => JSON.stringify(payload);

export const storefrontApi = {
	getProducts: () => apiRequest("/products"),
	getFeaturedProducts: () => apiRequest("/products/featured"),
	getProductsByCategory: (category) => apiRequest(`/products/category/${encodeURIComponent(category)}`),
	getRecommendations: () => apiRequest("/products/recommendations"),

	getProfile: () => apiRequest("/auth/profile"),
	login: (payload) => apiRequest("/auth/login", { method: "POST", body: jsonBody(payload) }, false),
	signup: (payload) => apiRequest("/auth/signup", { method: "POST", body: jsonBody(payload) }, false),
	logout: () => apiRequest("/auth/logout", { method: "POST" }, false),

	getCart: () => apiRequest("/cart"),
	addToCart: (productId) => apiRequest("/cart", { method: "POST", body: jsonBody({ productId }) }),
	updateCartQuantity: (productId, quantity) =>
		apiRequest(`/cart/${encodeURIComponent(productId)}`, { method: "PUT", body: jsonBody({ quantity }) }),
	removeFromCart: (productId) =>
		apiRequest("/cart", { method: "DELETE", body: jsonBody({ productId }) }),
	clearCart: () => apiRequest("/cart", { method: "DELETE", body: jsonBody({}) }),

	getCoupon: () => apiRequest("/coupons"),
	validateCoupon: (code) => apiRequest("/coupons/validate", { method: "POST", body: jsonBody({ code }) }),
	validateGiftCard: (code) => apiRequest("/gift-cards/validate", { method: "POST", body: jsonBody({ code }) }),

	createCheckoutSession: (payload) =>
		apiRequest("/payments/create-checkout-session", {
			method: "POST",
			headers: { "Idempotency-Key": globalThis.crypto?.randomUUID?.() || `checkout-${Date.now()}` },
			body: jsonBody(payload),
		}),
	confirmCheckout: (sessionId) =>
		apiRequest("/payments/checkout-success", { method: "POST", body: jsonBody({ sessionId }) }),
	cancelCheckout: (checkoutAttemptId) =>
		apiRequest("/payments/cancel", { method: "POST", body: jsonBody({ checkoutAttemptId }) }),

	getAnalytics: () => apiRequest("/analytics"),
	createProduct: (payload) => apiRequest("/products", { method: "POST", body: jsonBody(payload) }),
	toggleFeaturedProduct: (productId) => apiRequest(`/products/${productId}`, { method: "PATCH" }),
	deleteProduct: (productId) => apiRequest(`/products/${productId}`, { method: "DELETE" }),
	getGiftCards: () => apiRequest("/gift-cards"),
	issueGiftCard: async (payload) => {
		const result = await apiRequest("/gift-cards", { method: "POST", body: jsonBody(payload) });
		return result?.giftCard || result;
	},
};
