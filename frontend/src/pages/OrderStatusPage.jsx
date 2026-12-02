import { ArrowRight, Check, CircleAlert, Clock3, Copy, LoaderCircle, RotateCw } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { storefrontApi } from "../api";

function OrderStatusPage({ status, onVerified, isDemo = false }) {
	const successRoute = status === "success";
	const location = useLocation();
	const sessionId = new URLSearchParams(location.search).get("session_id");
	const checkoutAttemptId = new URLSearchParams(location.search).get("checkout_attempt_id");
	const attemptedSession = useRef(null);
	const attemptedCancellation = useRef(null);
	const [result, setResult] = useState(() => location.state?.order || null);
	const [phase, setPhase] = useState(successRoute ? "checking" : "cancel");
	const [error, setError] = useState("");

	const verify = async () => {
		if (!successRoute) return;
		if (isDemo) {
			const demoResult = result || { orderNumber: "DD-DEMO-1001", paymentStatus: "paid", rewardCoupon: location.state?.rewardCoupon || null };
			setResult(demoResult);
			setPhase("paid");
			onVerified?.(demoResult);
			return;
		}

		if (!sessionId) {
			setError("This confirmation link is missing its Stripe session ID.");
			setPhase("error");
			return;
		}

		setPhase("checking");
		setError("");
		try {
			const confirmation = await storefrontApi.confirmCheckout(sessionId);
			setResult(confirmation);
			if (confirmation?.paymentStatus === "paid" || confirmation?.success) {
				setPhase("paid");
				onVerified?.(confirmation);
			} else {
				setPhase("pending");
			}
		} catch (verificationError) {
			const code = verificationError.details?.details?.code;
			if (code === "PAYMENT_NOT_PAID") setPhase("pending");
			else {
				setError(verificationError.message);
				setPhase("error");
			}
		}
	};

	useEffect(() => {
		const attemptKey = isDemo ? "demo" : sessionId || "missing";
		if (!successRoute || attemptedSession.current === attemptKey) return;
		attemptedSession.current = attemptKey;
		verify();
	}, [isDemo, sessionId, successRoute]);

	useEffect(() => {
		if (successRoute || isDemo || !checkoutAttemptId || attemptedCancellation.current === checkoutAttemptId) return;
		attemptedCancellation.current = checkoutAttemptId;
		storefrontApi.cancelCheckout(checkoutAttemptId).catch(() => {
			// Stripe expiration will release reserved promotions if this best-effort call cannot complete.
		});
	}, [checkoutAttemptId, isDemo, successRoute]);

	if (!successRoute) {
		return (
			<div className="status-page page-container">
				<div className="status-card status-cancel">
					<div className="status-icon"><CircleAlert size={28} /></div>
					<p className="eyebrow">DashDoor / Checkout paused</p>
					<h1>No worries.<br /><em>Your cart is safe.</em></h1>
					<p>Nothing was charged. Your selected doors are still waiting whenever you’re ready.</p>
					<Link to="/cart" className="button button-primary">Return to cart <ArrowRight size={17} /></Link>
				</div>
			</div>
		);
	}

	if (phase === "checking") {
		return <StatusShell icon={<LoaderCircle className="spin" size={28} />} eyebrow="Verifying payment" title={<>One moment.<br /><em>We’re checking.</em></>} copy="Stripe is confirming your payment and we’re preparing the order details." />;
	}

	if (phase === "pending") {
		return <StatusShell icon={<Clock3 size={28} />} eyebrow="Payment processing" title={<>Almost there.<br /><em>Still processing.</em></>} copy="Your payment has not finished processing yet. No need to submit another order." action={<button type="button" className="button button-primary" onClick={verify}><RotateCw size={16} /> Check again</button>} />;
	}

	if (phase === "error") {
		return <StatusShell isError icon={<CircleAlert size={28} />} eyebrow="Confirmation unavailable" title={<>We hit a snag.<br /><em>Your payment is safe.</em></>} copy={error || "We could not verify this order yet."} action={<><button type="button" className="button button-primary" onClick={verify}><RotateCw size={16} /> Try again</button><Link to="/shop" className="text-link">Return to the shop</Link></>} />;
	}

	const reward = result?.rewardCoupon;
	const orderNumber = result?.orderNumber || result?.orderId || "Confirmed";

	return (
		<div className="status-page page-container">
			<div className="status-card status-success">
				<div className="status-icon"><Check size={28} /></div>
				<p className="eyebrow">DashDoor / Order received</p>
				<h1>A good choice.<br /><em>Thank you.</em></h1>
				<p>This test-mode payment is recorded for the demo. No physical products will be shipped.</p>
				<div className="order-detail"><span>Order number</span><strong>{orderNumber}</strong><span>Payment</span><strong>Paid</strong></div>
				{reward?.code && (
					<div className="reward-card">
						<span>For your next order</span>
						<strong>{reward.discountPercentage || 10}% off · {reward.code}</strong>
						<button type="button" onClick={() => navigator.clipboard?.writeText(reward.code)}><Copy size={13} /> Copy code</button>
					</div>
				)}
				<Link to="/shop" className="button button-primary">Keep browsing <ArrowRight size={17} /></Link>
			</div>
		</div>
	);
}

function StatusShell({ icon, eyebrow, title, copy, action, isError = false }) {
	return (
		<div className="status-page page-container">
			<div className={`status-card ${isError ? "status-cancel" : "status-success"}`}>
				<div className="status-icon">{icon}</div>
				<p className="eyebrow">DashDoor / {eyebrow}</p>
				<h1>{title}</h1>
				<p>{copy}</p>
				{action && <div className="status-actions">{action}</div>}
			</div>
		</div>
	);
}

export default OrderStatusPage;
