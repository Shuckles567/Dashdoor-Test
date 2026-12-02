import { ArrowLeft, ArrowRight, CreditCard, Gift, LoaderCircle, Minus, Plus, Tag, Trash2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import ProductCard from "../components/ProductCard";
import { formatCurrency } from "../data";

function CartPage({
	cart,
	recommendations,
	coupon,
	giftCard,
	onUpdateQuantity,
	onRemove,
	onApplyCoupon,
	onApplyGiftCard,
	onCheckout,
	onAdd,
	isCheckingOut = false,
}) {
	const [couponInput, setCouponInput] = useState(coupon?.code || "");
	const [giftCardInput, setGiftCardInput] = useState(giftCard?.code || "");
	const [applying, setApplying] = useState(null);

	useEffect(() => setCouponInput(coupon?.code || ""), [coupon]);
	useEffect(() => setGiftCardInput(giftCard?.code || ""), [giftCard]);

	const totals = useMemo(() => {
		const subtotal = cart.reduce((sum, item) => sum + Number(item.price) * item.quantity, 0);
		const couponPercent = Number(coupon?.discountPercentage ?? coupon?.discount ?? 0);
		const couponDiscount = subtotal * (couponPercent / 100);
		const balance = Number(giftCard?.balance ?? 0);
		const giftApplied = Math.min(balance, Math.max(0, subtotal - couponDiscount));
		return {
			subtotal,
			couponPercent,
			couponDiscount,
			giftApplied,
			total: Math.max(0, subtotal - couponDiscount - giftApplied),
		};
	}, [cart, coupon, giftCard]);

	const applyCode = async (kind) => {
		setApplying(kind);
		try {
			if (kind === "coupon") await onApplyCoupon(couponInput);
			else await onApplyGiftCard(giftCardInput);
		} finally {
			setApplying(null);
		}
	};

	const recommendationGrid = recommendations?.length ? recommendations : [];

	if (!cart.length) {
		return (
			<div className="page-container empty-cart-page">
				<div className="empty-state large-empty-state">
					<div className="empty-state-mark"><Tag size={28} /></div>
					<p className="eyebrow">Your cart / 00</p>
					<h1>Nothing here<br /><em>yet.</em></h1>
					<p>Your selected doors and hardware will show up here when you’re ready.</p>
					<Link to="/shop" className="button button-primary">Browse doors <ArrowRight size={17} /></Link>
				</div>
			</div>
		);
	}

	return (
		<div className="page-container cart-page">
			<div className="breadcrumb"><Link to="/">Home</Link><span>/</span><span>Your cart</span></div>
			<div className="cart-heading">
				<div><p className="eyebrow">Your cart / {String(cart.length).padStart(2, "0")}</p><h1>Build your<br /><em>opening.</em></h1></div>
				<Link to="/shop" className="text-link"><ArrowLeft size={16} /> Continue browsing</Link>
			</div>
			<div className="cart-layout">
				<div className="cart-items">
					{cart.map((item) => (
						<article className="cart-item" key={item.id}>
							<img src={item.image} alt={item.name} />
							<div className="cart-item-content">
								<div className="product-meta"><span>{item.categoryLabel}</span><span>{item.color}</span></div>
								<h2>{item.name}</h2>
								<p>{item.description}</p>
								<button type="button" className="remove-button" onClick={() => onRemove(item.id)}><Trash2 size={14} /> Remove</button>
							</div>
							<div className="cart-item-side">
								<span className="cart-item-price">{formatCurrency(item.price * item.quantity)}</span>
								<div className="quantity-control">
									<button type="button" onClick={() => onUpdateQuantity(item.id, item.quantity - 1)} aria-label={`Decrease ${item.name} quantity`}><Minus size={14} /></button>
									<span>{item.quantity}</span>
									<button type="button" onClick={() => onUpdateQuantity(item.id, item.quantity + 1)} aria-label={`Increase ${item.name} quantity`}><Plus size={14} /></button>
								</div>
							</div>
						</article>
					))}
					<div className="cart-note"><span>Good to know</span><p>Orders over $200 earn a one-time 10% coupon after payment is confirmed.</p></div>
				</div>
				<aside className="summary-card" id="order-summary">
					<p className="eyebrow">Order summary</p><h2>Your project list</h2>
					<div className="summary-lines">
						<div><span>Subtotal</span><strong>{formatCurrency(totals.subtotal)}</strong></div>
						{coupon && <div className="discount-line"><span>Coupon ({coupon.code})</span><strong>-{formatCurrency(totals.couponDiscount)}</strong></div>}
						{giftCard && <div className="discount-line"><span>Gift card ({giftCard.code})</span><strong>-{formatCurrency(totals.giftApplied)}</strong></div>}
						<div className="summary-total"><span>Total</span><strong>{formatCurrency(totals.total)}</strong></div>
					</div>

					<div className="promotion-stack" id="discounts">
						<div className="coupon-box">
							<label htmlFor="coupon"><Tag size={15} /> Coupon code</label>
							<div><input id="coupon" value={couponInput} onChange={(event) => setCouponInput(event.target.value)} placeholder="DASH10" autoComplete="off" /><button type="button" disabled={!couponInput.trim() || applying === "coupon"} onClick={() => applyCode("coupon")}>{applying === "coupon" ? "Checking…" : "Apply"}</button></div>
							{coupon && <small>{coupon.code} applied · {totals.couponPercent}% off</small>}
						</div>
						<div className="coupon-box gift-card-box">
							<label htmlFor="gift-card"><Gift size={15} /> Gift card</label>
							<div><input id="gift-card" value={giftCardInput} onChange={(event) => setGiftCardInput(event.target.value)} placeholder="DD-GIFT-XXXX" autoComplete="off" /><button type="button" disabled={!giftCardInput.trim() || applying === "gift"} onClick={() => applyCode("gift")}>{applying === "gift" ? "Checking…" : "Apply"}</button></div>
							{giftCard && <small>{formatCurrency(giftCard.balance)} available on {giftCard.code}</small>}
						</div>
					</div>

					<button className="button button-primary checkout-button" onClick={onCheckout} disabled={isCheckingOut}>
						{isCheckingOut ? <><LoaderCircle className="spin" size={17} /> Opening secure checkout</> : <>Continue to checkout <ArrowRight size={17} /></>}
					</button>
					<p className="secure-note"><CreditCard size={12} /> Secure Stripe checkout · delivery calculated at checkout</p>
				</aside>
			</div>
			<section className="cart-recommendations" id="recommendations">
				<div className="section-heading section-heading-row"><div><p className="eyebrow">Complete the project</p><h2>Picked <em>for you.</em></h2></div><Link to="/shop" className="text-link">Browse all <ArrowRight size={16} /></Link></div>
				{recommendationGrid.length ? <div className="product-grid product-grid-compact">{recommendationGrid.slice(0, 4).map((product) => <ProductCard key={product.id} product={product} onAdd={onAdd} />)}</div> : <p className="recommendation-empty">Fresh recommendations will appear here as the catalog grows.</p>}
			</section>
		</div>
	);
}

export default CartPage;
