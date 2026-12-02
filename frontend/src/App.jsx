import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, Navigate, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import { ArrowRight, ArrowUpRight, Instagram, LoaderCircle, LockKeyhole, MapPin } from "lucide-react";
import { storefrontApi } from "./api";
import QuestionAssistant from "./components/QuestionAssistant";
import SiteHeader from "./components/SiteHeader";
import Toast from "./components/Toast";
import { createDemoAnalytics, normalizeCart, normalizeProduct, normalizeProducts, randomRecommendations } from "./commerce";
import { products as seedProducts } from "./data";
import AboutPage from "./pages/AboutPage";
import AdminPage from "./pages/AdminPage";
import AuthPage from "./pages/AuthPage";
import CartPage from "./pages/CartPage";
import CatalogPage from "./pages/CatalogPage";
import HomePage from "./pages/HomePage";
import NotFoundPage from "./pages/NotFoundPage";
import OrderStatusPage from "./pages/OrderStatusPage";

const IS_DEMO = import.meta.env.VITE_DEMO_MODE !== "false";
const demoCatalog = seedProducts.map(normalizeProduct);
const initialDemoGiftCards = [{ code: "DOOR50", initialBalance: 50, balance: 50, isActive: true }];

const readStorage = (key, fallback) => {
	try {
		const stored = window.localStorage.getItem(key);
		return stored ? JSON.parse(stored) : fallback;
	} catch {
		return fallback;
	}
};

function Footer() {
	return (
		<footer className="site-footer">
			<div className="footer-top page-container">
				<div className="footer-brand"><span className="brand-mark">D</span><span className="brand-name">DashDoor<span>.</span></span><p>Doors made simple for<br />homes and businesses.</p></div>
				<div className="footer-column"><p className="eyebrow">Explore</p><Link to="/shop">All doors</Link><Link to="/category/exterior">Exterior doors</Link><Link to="/category/commercial">Commercial</Link><Link to="/about">About DashDoor</Link></div>
				<div className="footer-column"><p className="eyebrow">Help</p><Link to="/about">Shipping & returns</Link><Link to="/about">Care guide</Link><a href="mailto:hello@dashdoor.example">Contact studio</a><Link to="/login">Account</Link></div>
				<div className="footer-contact"><p className="eyebrow">Talk to the team</p><a href="mailto:hello@dashdoor.example">hello@dashdoor.example <ArrowUpRight size={14} /></a><p><MapPin size={14} /> Serving homes nationwide</p><a href="https://instagram.com" target="_blank" rel="noreferrer"><Instagram size={15} /> @dashdoor.co</a></div>
			</div>
			<div className="footer-bottom page-container"><span>© 2026 DashDoor</span><span>Open better <span className="footer-dot">●</span></span><span>Privacy / Terms</span></div>
		</footer>
	);
}

function AdminAccess({ isDemo, authReady, user, children }) {
	const location = useLocation();
	if (!isDemo && !authReady) {
		return <div className="page-container route-loading"><LoaderCircle className="spin" size={26} /><span>Checking admin access</span></div>;
	}
	if (!isDemo && !user) return <Navigate to="/login" replace state={{ from: `${location.pathname}${location.search}` }} />;
	if (!isDemo && user?.role !== "admin") {
		return (
			<div className="page-container access-denied">
				<LockKeyhole size={32} />
				<p className="eyebrow">Admin access only</p>
				<h1>This room is<br /><em>for the studio team.</em></h1>
				<p>Your customer account is working, but it does not have permission to manage the catalog.</p>
				<Link className="button button-primary" to="/shop">Return to the store <ArrowRight size={16} /></Link>
			</div>
		);
	}
	return children;
}

function App() {
	const navigate = useNavigate();
	const location = useLocation();
	const toastTimer = useRef(null);
	const [catalog, setCatalog] = useState(() => IS_DEMO ? readStorage("dashdoor-catalog", demoCatalog).map(normalizeProduct) : demoCatalog);
	const [cart, setCart] = useState(() => IS_DEMO ? readStorage("dashdoor-cart", []) : []);
	const [user, setUser] = useState(() => IS_DEMO ? readStorage("dashdoor-user", null) : null);
	const [coupon, setCoupon] = useState(() => IS_DEMO ? readStorage("dashdoor-coupon", null) : null);
	const [giftCard, setGiftCard] = useState(() => IS_DEMO ? readStorage("dashdoor-applied-gift-card", null) : null);
	const [giftCards, setGiftCards] = useState(() => IS_DEMO ? readStorage("dashdoor-gift-cards", initialDemoGiftCards) : []);
	const [recommendations, setRecommendations] = useState(() => randomRecommendations(demoCatalog, cart));
	const [analytics, setAnalytics] = useState(() => createDemoAnalytics(demoCatalog));
	const [searchValue, setSearchValue] = useState("");
	const [toast, setToast] = useState(null);
	const [authReady, setAuthReady] = useState(IS_DEMO);
	const [isCheckingOut, setIsCheckingOut] = useState(false);

	const notify = useCallback((message, type = "success") => {
		window.clearTimeout(toastTimer.current);
		setToast({ message, type });
		toastTimer.current = window.setTimeout(() => setToast(null), 3600);
	}, []);

	useEffect(() => () => window.clearTimeout(toastTimer.current), []);

	useEffect(() => {
		if (!IS_DEMO) return;
		window.localStorage.setItem("dashdoor-cart", JSON.stringify(cart));
	}, [cart]);

	useEffect(() => {
		if (!IS_DEMO) return;
		window.localStorage.setItem("dashdoor-catalog", JSON.stringify(catalog));
	}, [catalog]);

	useEffect(() => {
		if (!IS_DEMO) return;
		if (user) window.localStorage.setItem("dashdoor-user", JSON.stringify(user));
		else window.localStorage.removeItem("dashdoor-user");
	}, [user]);

	useEffect(() => {
		if (!IS_DEMO) return;
		if (coupon) window.localStorage.setItem("dashdoor-coupon", JSON.stringify(coupon));
		else window.localStorage.removeItem("dashdoor-coupon");
	}, [coupon]);

	useEffect(() => {
		if (!IS_DEMO) return;
		if (giftCard) window.localStorage.setItem("dashdoor-applied-gift-card", JSON.stringify(giftCard));
		else window.localStorage.removeItem("dashdoor-applied-gift-card");
		window.localStorage.setItem("dashdoor-gift-cards", JSON.stringify(giftCards));
	}, [giftCard, giftCards]);

	const loadCustomerState = useCallback(async () => {
		const [cartResult, couponResult] = await Promise.allSettled([
			storefrontApi.getCart(),
			storefrontApi.getCoupon(),
		]);
		if (cartResult.status === "fulfilled") setCart(normalizeCart(cartResult.value));
		if (couponResult.status === "fulfilled") setCoupon(couponResult.value || null);
	}, []);

	useEffect(() => {
		if (IS_DEMO) return undefined;
		let active = true;
		const bootstrap = async () => {
			const [productsResult, profileResult] = await Promise.allSettled([
				storefrontApi.getProducts(),
				storefrontApi.getProfile(),
			]);

			if (!active) return;
			if (productsResult.status === "fulfilled") {
				const liveProducts = normalizeProducts(productsResult.value);
				if (liveProducts.length) setCatalog(liveProducts);
			} else {
				notify("The live catalog is unavailable, so sample products are showing.", "error");
			}

			if (profileResult.status === "fulfilled") {
				setUser(profileResult.value);
				await loadCustomerState();
			}
			if (active) setAuthReady(true);
		};
		bootstrap();
		return () => { active = false; };
	}, [loadCustomerState, notify]);

	useEffect(() => {
		if (location.pathname !== "/cart") return undefined;
		let active = true;
		const loadRecommendations = async () => {
			if (IS_DEMO) {
				setRecommendations(randomRecommendations(catalog, cart));
				return;
			}
			try {
				const recommended = normalizeProducts(await storefrontApi.getRecommendations());
				const cartIds = new Set(cart.map((item) => item.id));
				if (active) setRecommendations(recommended.filter((product) => !cartIds.has(product.id)));
			} catch {
				if (active) setRecommendations(randomRecommendations(catalog, cart));
			}
		};
		loadRecommendations();
		return () => { active = false; };
	}, [cart, catalog, location.pathname]);

	useEffect(() => {
		if (location.pathname !== "/admin") return undefined;
		if (IS_DEMO) {
			setAnalytics(createDemoAnalytics(catalog));
			return undefined;
		}
		if (user?.role !== "admin") return undefined;
		let active = true;
		Promise.allSettled([storefrontApi.getAnalytics(), storefrontApi.getGiftCards()]).then(([analyticsResult, cardsResult]) => {
			if (!active) return;
			if (analyticsResult.status === "fulfilled") setAnalytics(analyticsResult.value);
			else notify("Analytics could not be loaded.", "error");
			if (cardsResult.status === "fulfilled") setGiftCards(cardsResult.value?.giftCards || cardsResult.value || []);
		});
		return () => { active = false; };
	}, [catalog, location.pathname, notify, user]);

	const cartCount = useMemo(() => cart.reduce((sum, item) => sum + item.quantity, 0), [cart]);

	const addToCart = async (product) => {
		if (IS_DEMO) {
			setCart((current) => {
				const existing = current.find((item) => item.id === product.id);
				return existing
					? current.map((item) => item.id === product.id ? { ...item, quantity: item.quantity + 1 } : item)
					: [...current, { ...product, quantity: 1 }];
			});
			notify(`${product.name} added to your cart.`);
			return;
		}
		if (!user) {
			notify("Sign in to keep your cart synced.", "error");
			navigate("/login", { state: { from: location.pathname } });
			return;
		}
		try {
			await storefrontApi.addToCart(product.id);
			setCart(normalizeCart(await storefrontApi.getCart()));
			notify(`${product.name} added to your cart.`);
		} catch (error) {
			notify(error.message, "error");
		}
	};

	const updateQuantity = async (id, quantity) => {
		if (IS_DEMO) {
			setCart((current) => quantity <= 0 ? current.filter((item) => item.id !== id) : current.map((item) => item.id === id ? { ...item, quantity } : item));
			return;
		}
		try {
			await storefrontApi.updateCartQuantity(id, Math.max(0, quantity));
			setCart(normalizeCart(await storefrontApi.getCart()));
		} catch (error) {
			notify(error.message, "error");
		}
	};

	const removeFromCart = async (id) => {
		if (IS_DEMO) setCart((current) => current.filter((item) => item.id !== id));
		else {
			try {
				await storefrontApi.removeFromCart(id);
				setCart(normalizeCart(await storefrontApi.getCart()));
			} catch (error) {
					notify(error.message, "error");
					return;
				}
			}
		notify("Product removed from your cart.");
	};

	const applyCoupon = async (code) => {
		const normalized = code.trim().toUpperCase();
		if (!normalized) return;
		if (IS_DEMO) {
			const earnedCoupon = readStorage("dashdoor-reward-coupon", null);
			const offers = { DASH10: 10, TRADE15: 15, ...(earnedCoupon?.code ? { [earnedCoupon.code]: earnedCoupon.discountPercentage } : {}) };
			if (!offers[normalized]) {
				notify("That coupon is not valid. Try DASH10 in demo mode.", "error");
				return;
			}
			setCoupon({ code: normalized, discountPercentage: offers[normalized] });
			notify(`${normalized} applied — ${offers[normalized]}% off.`);
			return;
		}
		if (!user) {
			notify("Sign in before applying an account coupon.", "error");
			return;
		}
		try {
			const validated = await storefrontApi.validateCoupon(normalized);
			setCoupon({ code: validated.code, discountPercentage: validated.discountPercentage });
			notify(`${validated.code} applied — ${validated.discountPercentage}% off.`);
		} catch (error) {
			notify(error.message, "error");
		}
	};

	const applyGiftCard = async (code) => {
		const normalized = code.trim().toUpperCase();
		if (!normalized) return;
		if (IS_DEMO) {
			const card = giftCards.find((item) => item.code.toUpperCase() === normalized && item.isActive !== false && Number(item.balance) > 0);
			if (!card) {
				notify("That gift card is inactive or has no remaining balance. Try DOOR50.", "error");
				return;
			}
			setGiftCard({ code: card.code, balance: Number(card.balance) });
			notify(`${card.code} has $${Number(card.balance).toFixed(2)} available.`);
			return;
		}
		if (!user) {
			notify("Sign in before applying a gift card.", "error");
			return;
		}
		try {
			const validated = await storefrontApi.validateGiftCard(normalized);
			setGiftCard({ code: validated.code, balance: Number(validated.balance) });
			notify(`${validated.code} has $${Number(validated.balance).toFixed(2)} available.`);
		} catch (error) {
			notify(error.message, "error");
		}
	};

	const checkout = async () => {
		if (!cart.length) {
			notify("Your cart is empty.", "error");
			return;
		}
		setIsCheckingOut(true);
		try {
			if (IS_DEMO) {
				const subtotal = cart.reduce((sum, item) => sum + item.price * item.quantity, 0);
				const previousReward = readStorage("dashdoor-reward-coupon", null);
				if (previousReward?.code && previousReward.code === coupon?.code) window.localStorage.removeItem("dashdoor-reward-coupon");
				const rewardCoupon = subtotal > 200 ? { code: `NEXT10-${Math.random().toString(36).slice(2, 7).toUpperCase()}`, discountPercentage: 10 } : null;
				if (rewardCoupon) window.localStorage.setItem("dashdoor-reward-coupon", JSON.stringify(rewardCoupon));
				if (giftCard) {
					const couponPercent = Number(coupon?.discountPercentage || 0);
					const afterCoupon = subtotal * (1 - couponPercent / 100);
					const spent = Math.min(Number(giftCard.balance), afterCoupon);
					setGiftCards((current) => current.map((card) => card.code === giftCard.code ? { ...card, balance: Math.max(0, Number(card.balance) - spent), isActive: Number(card.balance) - spent > 0 } : card));
				}
				setCart([]);
				setCoupon(null);
				setGiftCard(null);
				navigate("/purchase-success?demo_paid=1", { state: { order: { orderNumber: `DD-DEMO-${Math.floor(1000 + Math.random() * 8999)}`, paymentStatus: "paid", rewardCoupon } } });
				return;
			}

			if (!user) {
				navigate("/login", { state: { from: "/cart" } });
				return;
			}

			const session = await storefrontApi.createCheckoutSession({
				products: cart.map((item) => ({ productId: item.id, quantity: item.quantity })),
				couponCode: coupon?.code || null,
				giftCardCode: giftCard?.code || null,
			});
			if (!session?.url) throw new Error("Stripe did not return a checkout URL.");
			window.location.assign(session.url);
		} catch (error) {
			notify(error.message, "error");
		} finally {
			setIsCheckingOut(false);
		}
	};

	const handleSearch = (value, options = {}) => {
		setSearchValue(value);
		if (options.submit === false) return;
		const trimmed = value.trim();
		navigate(trimmed ? `/search?q=${encodeURIComponent(trimmed)}` : "/shop");
	};

	const authenticate = async (form, isSignup, destination) => {
		if (isSignup && form.password !== form.confirmPassword) {
			notify("Passwords do not match.", "error");
			return;
		}
		try {
			let nextUser;
			if (IS_DEMO) {
				nextUser = {
					name: isSignup ? form.name : form.email.split("@")[0],
					email: form.email,
					role: form.email.toLowerCase().startsWith("admin@") ? "admin" : "customer",
				};
			} else {
				nextUser = await (isSignup ? storefrontApi.signup({ name: form.name, email: form.email, password: form.password }) : storefrontApi.login({ email: form.email, password: form.password }));
				await loadCustomerState();
			}
			setUser(nextUser);
			notify(isSignup ? "Welcome to DashDoor." : "Welcome back.");
			navigate(destination || "/shop");
		} catch (error) {
			notify(error.message, "error");
		}
	};

	const logout = async () => {
		try {
			if (!IS_DEMO) await storefrontApi.logout();
		} catch (error) {
			notify(error.message, "error");
		} finally {
			setUser(null);
			if (!IS_DEMO) {
				setCart([]);
				setCoupon(null);
				setGiftCard(null);
			}
			navigate("/");
		}
	};

	const createProduct = async (product) => {
		try {
			const demoId = `custom-${Date.now()}`;
			const created = IS_DEMO
				? normalizeProduct({ ...product, id: demoId, _id: demoId })
				: normalizeProduct(await storefrontApi.createProduct(product));
			setCatalog((current) => [created, ...current]);
			notify(`${created.name} added to the catalog.`);
			return created;
		} catch (error) {
			notify(error.message, "error");
			throw error;
		}
	};

	const deleteProduct = async (id, product) => {
		try {
			if (!IS_DEMO) await storefrontApi.deleteProduct(id);
			setCatalog((current) => current.filter((item) => item.id !== id));
			setCart((current) => current.filter((item) => item.id !== id));
			notify(`${product?.name || "Product"} removed from the catalog.`);
		} catch (error) {
			notify(error.message, "error");
			throw error;
		}
	};

	const toggleFeaturedProduct = async (id) => {
		try {
			if (IS_DEMO) {
				setCatalog((current) => current.map((item) => item.id === id ? { ...item, isFeatured: !item.isFeatured, badge: item.isFeatured ? "" : "Featured" } : item));
			} else {
				const updated = normalizeProduct(await storefrontApi.toggleFeaturedProduct(id));
				setCatalog((current) => current.map((item) => item.id === id ? updated : item));
			}
			notify("Featured products updated.");
		} catch (error) {
			notify(error.message, "error");
			throw error;
		}
	};

	const issueGiftCard = async (payload) => {
		try {
			const issued = IS_DEMO
				? { code: (payload.code || `DD-GIFT-${Math.random().toString(36).slice(2, 8)}`).toUpperCase(), initialBalance: Number(payload.amount), balance: Number(payload.amount), isActive: true, recipientEmail: payload.recipientEmail || "" }
				: await storefrontApi.issueGiftCard(payload);
			setGiftCards((current) => [issued, ...current]);
			notify(`${issued.code} issued with a $${Number(issued.balance).toFixed(2)} balance.`);
			return issued;
		} catch (error) {
			notify(error.message, "error");
			throw error;
		}
	};

	const paymentVerified = () => {
		setCart([]);
		setCoupon(null);
		setGiftCard(null);
	};

	const showAdmin = IS_DEMO || user?.role === "admin";

	return (
		<div className="app-shell">
			<SiteHeader cartCount={cartCount} user={user} searchValue={searchValue} onSearch={handleSearch} onLogout={logout} showAdmin={showAdmin} />
			<main className="site-main" key={location.pathname + location.search}>
				<Routes>
					<Route path="/" element={<HomePage products={catalog} onAdd={addToCart} />} />
					<Route path="/shop" element={<CatalogPage products={catalog} onAdd={addToCart} />} />
					<Route path="/search" element={<CatalogPage products={catalog} onAdd={addToCart} />} />
					<Route path="/category/:slug" element={<CatalogPage products={catalog} onAdd={addToCart} />} />
					<Route path="/about" element={<AboutPage />} />
					<Route path="/cart" element={<CartPage cart={cart} recommendations={recommendations} coupon={coupon} giftCard={giftCard} onUpdateQuantity={updateQuantity} onRemove={removeFromCart} onApplyCoupon={applyCoupon} onApplyGiftCard={applyGiftCard} onCheckout={checkout} onAdd={addToCart} isCheckingOut={isCheckingOut} />} />
					<Route path="/login" element={<AuthPage mode="login" onAuthenticate={authenticate} />} />
					<Route path="/signup" element={<AuthPage mode="signup" onAuthenticate={authenticate} />} />
					<Route path="/admin" element={<AdminAccess isDemo={IS_DEMO} authReady={authReady} user={user}><AdminPage products={catalog} onCreateProduct={createProduct} onDeleteProduct={deleteProduct} onToggleFeatured={toggleFeaturedProduct} analytics={analytics} onIssueGiftCard={issueGiftCard} giftCards={giftCards} isLive={!IS_DEMO} /></AdminAccess>} />
					<Route path="/purchase-success" element={<OrderStatusPage status="success" onVerified={paymentVerified} isDemo={IS_DEMO} />} />
					<Route path="/purchase-cancel" element={<OrderStatusPage status="cancel" isDemo={IS_DEMO} />} />
					<Route path="*" element={<NotFoundPage />} />
				</Routes>
			</main>
			<Footer />
			<QuestionAssistant products={catalog} cartCount={cartCount} />
			<Toast toast={toast} onDismiss={() => setToast(null)} />
		</div>
	);
}

export default App;
