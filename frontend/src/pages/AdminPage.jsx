import {
	Check,
	DollarSign,
	Gift,
	Package,
	Plus,
	ShoppingBag,
	Star,
	Trash2,
	Users,
	X,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import AnalyticsLineChart from "../components/AnalyticsLineChart";
import { categories, categoryBySlug, formatCurrency } from "../data";
import "../admin.css";

const DEMO_ANALYTICS = {
	totalRevenue: 124860,
	totalSales: 184,
	users: 96,
	products: 14,
};

const DEMO_DAILY_SALES = [
	{ date: "2026-09-10", revenue: 12400, sales: 18 },
	{ date: "2026-09-11", revenue: 16850, sales: 24 },
	{ date: "2026-09-12", revenue: 14200, sales: 21 },
	{ date: "2026-09-13", revenue: 21300, sales: 31 },
	{ date: "2026-09-14", revenue: 19500, sales: 28 },
	{ date: "2026-09-15", revenue: 24760, sales: 35 },
	{ date: "2026-09-16", revenue: 15850, sales: 27 },
];

const DEMO_GIFT_CARDS = [
	{
		id: "demo-gift-card",
		code: "DD-GIFT-OPEN",
		recipientName: "Sample customer",
		recipientEmail: "customer@example.com",
		amount: 250,
		balance: 250,
		status: "active",
		createdAt: "2026-09-16",
	},
];

const EMPTY_PRODUCT_FORM = {
	name: "",
	description: "",
	price: "",
	category: "exterior",
	color: "",
	image: "",
};

const EMPTY_GIFT_CARD_FORM = {
	recipientName: "",
	recipientEmail: "",
	amount: "",
	message: "",
};

const ADMIN_VIEWS = new Set(["products", "analytics", "gift-cards"]);

const numberOr = (value, fallback = 0) => {
	const parsed = Number(value);
	return Number.isFinite(parsed) ? parsed : fallback;
};

const productId = (product) => product?._id || product?.id;

const isFeatured = (product) => Boolean(product?.isFeatured ?? product?.badge);

const formatDate = (value) => {
	if (!value) return "Just now";
	const date = new Date(value);
	if (Number.isNaN(date.getTime())) return String(value);
	return new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric" }).format(date);
};

const getErrorMessage = (error, fallback) => error?.message || fallback;

function AdminPage({
	products = [],
	onCreateProduct,
	onDeleteProduct,
	onToggleFeatured,
	analytics,
	onIssueGiftCard,
	giftCards,
	isLive = false,
}) {
	const [searchParams, setSearchParams] = useSearchParams();
	const [productForm, setProductForm] = useState(EMPTY_PRODUCT_FORM);
	const [giftCardForm, setGiftCardForm] = useState(EMPTY_GIFT_CARD_FORM);
	const [demoGiftCards, setDemoGiftCards] = useState(DEMO_GIFT_CARDS);
	const [submittingProduct, setSubmittingProduct] = useState(false);
	const [submittingGiftCard, setSubmittingGiftCard] = useState(false);
	const [pendingProductAction, setPendingProductAction] = useState("");
	const [message, setMessage] = useState(null);

	const createRequested = searchParams.get("action") === "create";
	const requestedView = searchParams.get("view");
	const tab = createRequested ? "products" : ADMIN_VIEWS.has(requestedView) ? requestedView : "overview";

	const summarySource = analytics?.analyticsData || analytics || {};
	const demoFallback = isLive ? { totalRevenue: 0, totalSales: 0, users: 0, products: 0 } : DEMO_ANALYTICS;
	const metrics = {
		totalRevenue: numberOr(summarySource.totalRevenue ?? summarySource.revenue, demoFallback.totalRevenue),
		totalSales: numberOr(summarySource.totalSales ?? summarySource.orders ?? summarySource.sales, demoFallback.totalSales),
		users: numberOr(summarySource.users ?? summarySource.totalUsers ?? summarySource.customers, demoFallback.users),
		products: numberOr(summarySource.products ?? summarySource.totalProducts, products.length || demoFallback.products),
	};

	const dailySales = useMemo(() => {
		const supplied = analytics?.dailySalesData || analytics?.dailySales || analytics?.series;
		return Array.isArray(supplied) ? supplied : isLive ? [] : DEMO_DAILY_SALES;
	}, [analytics, isLive]);

	const displayedGiftCards = Array.isArray(giftCards) ? giftCards : isLive ? [] : demoGiftCards;

	useEffect(() => {
		if (!createRequested) return undefined;
		const handleKeyDown = (event) => {
			if (event.key === "Escape") closeCreateProduct();
		};
		window.addEventListener("keydown", handleKeyDown);
		return () => window.removeEventListener("keydown", handleKeyDown);
	}, [createRequested]);

	const updateQuery = (updates) => {
		const next = new URLSearchParams(searchParams);
		Object.entries(updates).forEach(([key, value]) => {
			if (value) next.set(key, value);
			else next.delete(key);
		});
		setSearchParams(next);
	};

	const selectTab = (nextTab) => {
		setMessage(null);
		updateQuery({ view: nextTab === "overview" ? null : nextTab, action: null });
	};

	const openCreateProduct = () => updateQuery({ view: "products", action: "create" });
	const closeCreateProduct = () => updateQuery({ action: null });

	const updateProductForm = (field) => (event) => {
		setProductForm((current) => ({ ...current, [field]: event.target.value }));
	};

	const submitProduct = async (event) => {
		event.preventDefault();
		setMessage(null);
		const price = Number(productForm.price);
		if (!productForm.name.trim() || !productForm.description.trim() || !productForm.color.trim() || !productForm.image.trim() || !Number.isFinite(price) || price <= 0) {
			setMessage({ type: "error", text: "Complete every product field and enter a price greater than zero." });
			return;
		}

		const category = categoryBySlug[productForm.category] || categories[0];
		const payload = {
			name: productForm.name.trim(),
			description: productForm.description.trim(),
			price,
			category: category.slug,
			categoryLabel: category.name,
			color: productForm.color.trim(),
			image: productForm.image.trim(),
			isFeatured: false,
		};

		setSubmittingProduct(true);
		try {
			if (!onCreateProduct) throw new Error("Product creation is not connected yet.");
			await Promise.resolve(onCreateProduct(payload));
			setProductForm(EMPTY_PRODUCT_FORM);
			closeCreateProduct();
			setMessage({ type: "success", text: `${payload.name} was added to the catalog.` });
		} catch (error) {
			setMessage({ type: "error", text: getErrorMessage(error, "The product could not be created.") });
		} finally {
			setSubmittingProduct(false);
		}
	};

	const runProductAction = async (action, product) => {
		const id = productId(product);
		const handler = action === "delete" ? onDeleteProduct : onToggleFeatured;
		if (!handler) {
			setMessage({ type: "error", text: `${action === "delete" ? "Deleting" : "Featuring"} products is not connected yet.` });
			return;
		}
		if (action === "delete" && !window.confirm(`Delete ${product.name}? This cannot be undone.`)) return;

		setMessage(null);
		setPendingProductAction(`${action}:${id}`);
		try {
			await Promise.resolve(handler(id, product));
			setMessage({
				type: "success",
				text: action === "delete"
					? `${product.name} was deleted.`
					: `${product.name} is now ${isFeatured(product) ? "a standard product" : "featured"}.`,
			});
		} catch (error) {
			setMessage({ type: "error", text: getErrorMessage(error, `The product could not be ${action === "delete" ? "deleted" : "updated"}.`) });
		} finally {
			setPendingProductAction("");
		}
	};

	const updateGiftCardForm = (field) => (event) => {
		setGiftCardForm((current) => ({ ...current, [field]: event.target.value }));
	};

	const submitGiftCard = async (event) => {
		event.preventDefault();
		setMessage(null);
		const amount = Number(giftCardForm.amount);
		if (!giftCardForm.recipientName.trim() || !giftCardForm.recipientEmail.trim() || !Number.isFinite(amount) || amount < 10) {
			setMessage({ type: "error", text: "Add a recipient and a gift-card value of at least $10." });
			return;
		}

		const payload = {
			recipientName: giftCardForm.recipientName.trim(),
			recipientEmail: giftCardForm.recipientEmail.trim(),
			amount,
			message: giftCardForm.message.trim(),
		};

		setSubmittingGiftCard(true);
		try {
			if (onIssueGiftCard) {
				await Promise.resolve(onIssueGiftCard(payload));
			} else if (!isLive) {
				setDemoGiftCards((current) => [
					{
						...payload,
						id: `demo-card-${Date.now()}`,
						code: `DD-${Math.random().toString(36).slice(2, 6).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
						balance: amount,
						status: "active",
						createdAt: new Date().toISOString(),
					},
					...current,
				]);
			} else {
				throw new Error("Gift-card issuing is not connected yet.");
			}
			setGiftCardForm(EMPTY_GIFT_CARD_FORM);
			setMessage({ type: "success", text: `A ${formatCurrency(amount)} gift card was issued to ${payload.recipientEmail}.` });
		} catch (error) {
			setMessage({ type: "error", text: getErrorMessage(error, "The gift card could not be issued.") });
		} finally {
			setSubmittingGiftCard(false);
		}
	};

	const metricCards = [
		{ label: "Gross revenue", value: formatCurrency(metrics.totalRevenue), note: isLive ? "Paid orders" : "Demo store total", icon: DollarSign },
		{ label: "Orders", value: metrics.totalSales.toLocaleString(), note: isLive ? "Completed sales" : "184 sample orders", icon: ShoppingBag },
		{ label: "Customers", value: metrics.users.toLocaleString(), note: isLive ? "Registered accounts" : "96 sample accounts", icon: Users },
		{ label: "Products", value: metrics.products.toLocaleString(), note: `${products.length} currently loaded`, icon: Package },
	];

	return (
		<div className="page-container admin-page admin-page-v2">
			<div className="admin-header">
				<div>
					<p className="eyebrow">DashDoor / Admin studio</p>
					<h1>Store <em>overview.</em></h1>
					<div className={`admin-data-status ${isLive ? "admin-data-status-live" : ""}`}>
						<span aria-hidden="true" /> {isLive ? "Live store data" : "Preview data"}
					</div>
				</div>
				<button className="button button-primary" type="button" onClick={openCreateProduct}><Plus size={17} /> Add product</button>
			</div>

			<nav className="admin-tabs" aria-label="Admin sections">
				<button type="button" className={tab === "overview" ? "admin-tab-active" : ""} onClick={() => selectTab("overview")} aria-current={tab === "overview" ? "page" : undefined}>Overview</button>
				<button type="button" className={tab === "products" ? "admin-tab-active" : ""} onClick={() => selectTab("products")} aria-current={tab === "products" ? "page" : undefined}>Products <span>{products.length}</span></button>
				<button type="button" className={tab === "analytics" ? "admin-tab-active" : ""} onClick={() => selectTab("analytics")} aria-current={tab === "analytics" ? "page" : undefined}>Analytics</button>
				<button type="button" className={tab === "gift-cards" ? "admin-tab-active" : ""} onClick={() => selectTab("gift-cards")} aria-current={tab === "gift-cards" ? "page" : undefined}>Gift cards <span>{displayedGiftCards.length}</span></button>
			</nav>

			{message && <div className={`admin-inline-message admin-inline-message-${message.type}`} role={message.type === "error" ? "alert" : "status"}>{message.text}</div>}

			{tab === "overview" && (
				<>
					<div className="admin-metric-grid">
						{metricCards.map(({ label, value, note, icon: Icon }) => (
							<article className="admin-metric-card" key={label}>
								<div className="admin-metric-label"><span>{label}</span><Icon size={17} aria-hidden="true" /></div>
								<strong>{value}</strong>
								<small>{note}</small>
							</article>
						))}
					</div>

					<div className="admin-overview-grid">
						<section className="admin-panel">
							<div className="panel-heading">
								<div><p className="eyebrow">Live catalog</p><h2>Recent products</h2></div>
								<button className="text-link" type="button" onClick={() => selectTab("products")}>View all</button>
							</div>
							{products.length ? (
								<div className="admin-product-list">
									{products.slice(0, 5).map((product, index) => (
										<div key={productId(product) || `${product.name}-${index}`}>
											<img src={product.image} alt="" />
											<span>{product.name}</span>
											<small>{product.categoryLabel || categoryBySlug[product.category]?.name || product.category}</small>
											<strong>{formatCurrency(product.price)}</strong>
										</div>
									))}
								</div>
							) : <AdminEmptyState icon={Package} title="No products yet" text="Create the first door in your catalog." actionLabel="Add product" onAction={openCreateProduct} />}
						</section>

						<section className="admin-panel admin-overview-chart">
							<div className="panel-heading">
								<div><p className="eyebrow">Last seven days</p><h2>Revenue trend</h2></div>
								<button className="text-link" type="button" onClick={() => selectTab("analytics")}>Details</button>
							</div>
							<AnalyticsLineChart data={dailySales} compact />
						</section>
					</div>
				</>
			)}

			{tab === "products" && (
				<section className="admin-panel full-panel">
					<div className="panel-heading">
						<div><p className="eyebrow">Catalog / {products.length} products</p><h2>Product library</h2></div>
						<button className="button button-secondary" type="button" onClick={openCreateProduct}><Plus size={16} /> New product</button>
					</div>
					{products.length ? (
						<div className="admin-table-scroll">
							<table className="admin-product-table">
								<thead><tr><th scope="col">Product</th><th scope="col">Category</th><th scope="col">Price</th><th scope="col">Status</th><th scope="col"><span className="sr-only">Actions</span></th></tr></thead>
								<tbody>
									{products.map((product, index) => {
										const id = productId(product) || `${product.name}-${index}`;
										const featured = isFeatured(product);
										return (
											<tr key={id}>
												<td><div className="admin-product-cell"><img src={product.image} alt="" /><div><strong>{product.name}</strong><small>{product.color || "No finish specified"}</small></div></div></td>
												<td>{product.categoryLabel || categoryBySlug[product.category]?.name || product.category}</td>
												<td><strong>{formatCurrency(product.price)}</strong></td>
												<td><span className={`admin-product-status ${featured ? "admin-product-status-featured" : ""}`}>{featured ? "Featured" : "Standard"}</span></td>
												<td>
													<div className="admin-table-actions">
														<button type="button" className="admin-action-button" aria-pressed={featured} onClick={() => runProductAction("feature", product)} disabled={pendingProductAction === `feature:${productId(product)}`}><Star size={14} fill={featured ? "currentColor" : "none"} /> {featured ? "Unfeature" : "Feature"}</button>
														<button type="button" className="admin-action-button admin-action-button-danger" onClick={() => runProductAction("delete", product)} disabled={pendingProductAction === `delete:${productId(product)}`}><Trash2 size={14} /> Delete</button>
													</div>
												</td>
											</tr>
										);
									})}
								</tbody>
							</table>
						</div>
					) : <AdminEmptyState icon={Package} title="Your catalog is empty" text="Add a door product to make it available in the storefront." actionLabel="Add product" onAction={openCreateProduct} />}
				</section>
			)}

			{tab === "analytics" && (
				<div className="admin-analytics-view">
					<div className="admin-metric-grid admin-metric-grid-analytics">
						{metricCards.slice(0, 3).map(({ label, value, note, icon: Icon }) => (
							<article className="admin-metric-card" key={label}><div className="admin-metric-label"><span>{label}</span><Icon size={17} aria-hidden="true" /></div><strong>{value}</strong><small>{note}</small></article>
						))}
					</div>
					<section className="admin-panel admin-analytics-panel">
						<AnalyticsLineChart data={dailySales} title="Daily revenue" description="Paid revenue across the latest reporting window." />
					</section>
				</div>
			)}

			{tab === "gift-cards" && (
				<div className="admin-gift-card-grid">
					<section className="admin-panel admin-gift-card-form-panel">
						<div className="panel-heading"><div><p className="eyebrow">Store credit</p><h2>Issue a gift card</h2></div><Gift size={26} aria-hidden="true" /></div>
						<form className="admin-stacked-form" onSubmit={submitGiftCard}>
							<label>Recipient name<input value={giftCardForm.recipientName} onChange={updateGiftCardForm("recipientName")} autoComplete="name" required /></label>
							<label>Recipient email<input type="email" value={giftCardForm.recipientEmail} onChange={updateGiftCardForm("recipientEmail")} autoComplete="email" required /></label>
							<label>Value (USD)<input type="number" min="10" step="1" value={giftCardForm.amount} onChange={updateGiftCardForm("amount")} placeholder="100" required /></label>
							<label>Message <span>Optional</span><textarea rows="3" value={giftCardForm.message} onChange={updateGiftCardForm("message")} placeholder="A note for the recipient" /></label>
							<button className="button button-primary" type="submit" disabled={submittingGiftCard}><Gift size={16} /> {submittingGiftCard ? "Issuing…" : "Issue gift card"}</button>
						</form>
					</section>

					<section className="admin-panel admin-gift-card-list-panel">
						<div className="panel-heading"><div><p className="eyebrow">Issued / {displayedGiftCards.length}</p><h2>Gift cards</h2></div></div>
						{displayedGiftCards.length ? (
							<ul className="admin-gift-card-list">
								{displayedGiftCards.map((card, index) => {
									const amount = numberOr(card.amount ?? card.originalAmount ?? card.initialBalance ?? card.balance);
									const balance = numberOr(card.balance ?? card.remainingBalance, amount);
									const status = card.status || (card.isActive === false ? "inactive" : balance <= 0 ? "redeemed" : "active");
									return (
										<li key={card._id || card.id || card.code || index}>
										<div className="admin-gift-card-code"><Gift size={17} aria-hidden="true" /><div><code>{card.code || (card.last4 ? `•••• ${card.last4}` : "Code unavailable")}</code><small>{card.recipientName || card.recipientEmail || card.email || "Unassigned"}</small></div></div>
											<div className="admin-gift-card-values"><strong>{formatCurrency(balance)}</strong><small>of {formatCurrency(amount)} remaining</small></div>
											<div className="admin-gift-card-meta"><span className={`admin-gift-card-status admin-gift-card-status-${String(status).toLowerCase()}`}>{status}</span><span>{formatDate(card.createdAt || card.issuedAt)}</span></div>
										</li>
									);
								})}
							</ul>
						) : <AdminEmptyState icon={Gift} title="No gift cards issued" text="Issued cards and remaining balances will appear here." />}
					</section>
				</div>
			)}

			{createRequested && (
				<div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) closeCreateProduct(); }}>
					<section className="modal-card admin-product-modal" role="dialog" aria-modal="true" aria-labelledby="create-product-title">
						<button className="modal-close" type="button" onClick={closeCreateProduct} aria-label="Close add product dialog"><X size={19} /></button>
						<p className="eyebrow">Catalog / New product</p>
						<h2 id="create-product-title">Add a door.</h2>
						<form className="admin-product-form" onSubmit={submitProduct}>
							<div className="admin-form-grid">
								<label>Product name<input autoFocus value={productForm.name} onChange={updateProductForm("name")} placeholder="Charleston 3-Panel Entry" required /></label>
								<label>Price (USD)<input type="number" min="0.01" step="0.01" value={productForm.price} onChange={updateProductForm("price")} placeholder="489.00" required /></label>
								<label>Category<select value={productForm.category} onChange={updateProductForm("category")}>{categories.map((category) => <option value={category.slug} key={category.slug}>{category.name}</option>)}</select></label>
								<label>Color / finish<input value={productForm.color} onChange={updateProductForm("color")} placeholder="Warm white" required /></label>
								<label className="admin-field-wide">Description<textarea rows="3" value={productForm.description} onChange={updateProductForm("description")} placeholder="Construction, finish, and ideal use." required /></label>
								<label className="admin-field-wide">Image URL or data URI<input value={productForm.image} onChange={updateProductForm("image")} placeholder="https://… or data:image/…" required /></label>
							</div>
							{productForm.image && <div className="admin-image-preview"><img key={productForm.image} src={productForm.image} alt="New product preview" onError={(event) => { event.currentTarget.style.display = "none"; }} /><span>Image preview</span></div>}
							<div className="admin-modal-actions"><button className="button button-secondary" type="button" onClick={closeCreateProduct}>Cancel</button><button className="button button-primary" type="submit" disabled={submittingProduct}><Check size={16} /> {submittingProduct ? "Adding…" : "Add product"}</button></div>
						</form>
					</section>
				</div>
			)}
		</div>
	);
}

function AdminEmptyState({ icon: Icon, title, text, actionLabel, onAction }) {
	return (
		<div className="admin-empty-state">
			<div className="admin-empty-state-icon"><Icon size={23} aria-hidden="true" /></div>
			<h3>{title}</h3>
			<p>{text}</p>
			{actionLabel && <button className="button button-secondary" type="button" onClick={onAction}><Plus size={15} /> {actionLabel}</button>}
		</div>
	);
}

export default AdminPage;
