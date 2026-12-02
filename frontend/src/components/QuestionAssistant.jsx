import { useEffect, useId, useMemo, useRef, useState } from "react";
import { ArrowRight, MessageCircle, Send, X } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { categories } from "../data";
import "../question-assistant.css";

const STOP_WORDS = new Set([
	"a",
	"about",
	"an",
	"and",
	"are",
	"can",
	"door",
	"doors",
	"do",
	"find",
	"for",
	"have",
	"i",
	"in",
	"is",
	"looking",
	"me",
	"my",
	"need",
	"of",
	"on",
	"please",
	"product",
	"products",
	"show",
	"take",
	"the",
	"to",
	"want",
	"where",
	"with",
]);

const CATEGORY_TERMS = {
	exterior: ["exterior", "front door", "front doors", "entry door", "entry doors", "outside door", "outside doors"],
	interior: ["interior", "inside door", "inside doors", "room door", "room doors"],
	glass: ["glass door", "glass doors", "french door", "french doors", "full lite", "full light"],
	patio: ["patio", "sliding door", "sliding doors", "indoor outdoor", "lift and slide"],
	barn: ["barn door", "barn doors", "rail door", "rail doors"],
	commercial: ["commercial", "storefront", "business door", "business doors", "exit door", "exit doors"],
	hardware: ["hardware", "handle", "handles", "lever", "levers", "hinge", "hinges", "lock", "locks", "knob", "knobs"],
};

const ROUTE_INTENTS = [
	{
		intent: "admin-gift-cards",
		terms: ["issue gift card", "create gift card", "manage gift cards", "gift card dashboard"],
		to: "/admin?view=gift-cards",
		message: "Opening gift-card tools in the admin dashboard.",
	},
	{
		intent: "admin-create-product",
		terms: ["add product", "create product", "new product", "add a product", "create a product"],
		to: "/admin?view=products&action=create",
		message: "Opening the product tools in the admin dashboard.",
	},
	{
		intent: "admin-analytics",
		terms: ["analytics", "sales chart", "sales report", "reporting", "store performance"],
		to: "/admin?view=analytics",
		message: "Opening store analytics.",
	},
	{
		intent: "admin-products",
		terms: ["manage products", "product library", "admin products"],
		to: "/admin?view=products",
		message: "Opening the admin product library.",
	},
	{
		intent: "admin",
		terms: ["admin", "dashboard", "store overview"],
		to: "/admin",
		message: "Opening the admin dashboard.",
	},
	{
		intent: "cart-discounts",
		terms: ["coupon", "coupons", "promo", "promo code", "discount", "discount code", "gift card", "gift cards"],
		to: "/cart",
		message: "Opening your cart, where discounts and gift cards are applied.",
	},
	{
		intent: "cart",
		terms: ["cart", "bag", "basket", "checkout", "order summary", "my order"],
		to: "/cart",
		message: "Opening your cart.",
	},
	{
		intent: "signup",
		terms: ["sign up", "signup", "register", "create account", "new account"],
		to: "/signup",
		message: "Opening account creation.",
	},
	{
		intent: "login",
		terms: ["sign in", "signin", "log in", "login", "my account", "account"],
		to: "/login",
		message: "Opening account sign in.",
	},
	{
		intent: "about",
		terms: [
			"about",
			"our story",
			"shipping",
			"delivery",
			"returns",
			"return policy",
			"care guide",
			"contact",
			"contact studio",
		],
		to: "/about",
		message: "Opening information about DashDoor and its service.",
	},
	{
		intent: "home",
		terms: ["home", "homepage", "start page", "landing page"],
		to: "/",
		message: "Taking you to the DashDoor homepage.",
	},
	{
		intent: "shop",
		terms: ["shop", "catalog", "collection", "collections", "all doors", "all products", "browse doors", "browse products"],
		to: "/shop",
		message: "Opening the complete door catalog.",
	},
];

const SUGGESTIONS = [
	{ label: "Exterior doors", question: "Show me exterior doors" },
	{ label: "View my cart", question: "View my cart" },
	{ label: "Shipping & returns", question: "Where can I find shipping and returns?" },
];

function normalize(value = "") {
	return String(value)
		.normalize("NFD")
		.replace(/[\u0300-\u036f]/g, "")
		.toLowerCase()
		.replace(/&/g, " and ")
		.replace(/[^a-z0-9]+/g, " ")
		.trim()
		.replace(/\s+/g, " ");
}

function words(value) {
	return normalize(value).split(" ").filter(Boolean);
}

function includesTerm(question, term) {
	return ` ${question} `.includes(` ${normalize(term)} `);
}

function meaningfulWords(value) {
	return words(value).filter((word) => word.length >= 3 && !STOP_WORDS.has(word));
}

function productResult(product) {
	return {
		intent: "product",
		to: `/search?q=${encodeURIComponent(product.name)}`,
		message: `I found ${product.name}. Opening it in the catalog.`,
		productId: product.id,
	};
}

function findProduct(question, products) {
	if (!products.length) return null;

	const queryWords = meaningfulWords(question);
	if (!queryWords.length) return null;

	const nameWordFrequency = new Map();
	products.forEach((product) => {
		new Set(meaningfulWords(product.name)).forEach((word) => {
			nameWordFrequency.set(word, (nameWordFrequency.get(word) || 0) + 1);
		});
	});

	const candidates = products.map((product, index) => {
		const normalizedName = normalize(product.name);
		const nameWords = meaningfulWords(product.name);
		const supportingWords = new Set(
			meaningfulWords(`${product.categoryLabel || ""} ${product.color || ""} ${product.badge || ""}`),
		);
		const nameMatches = queryWords.filter((word) => nameWords.includes(word));
		const supportMatches = queryWords.filter((word) => supportingWords.has(word));
		const fullNameMentioned = question.includes(normalizedName);
		const queryNamesProduct = question.length >= 4 && normalizedName.includes(question);
		const uniqueNameMatch = nameMatches.some((word) => nameWordFrequency.get(word) === 1);
		const eligible =
			fullNameMentioned ||
			queryNamesProduct ||
			nameMatches.length >= 2 ||
			(nameMatches.length === 1 && uniqueNameMatch);
		const score =
			(fullNameMentioned ? 200 : 0) +
			(queryNamesProduct ? 120 : 0) +
			nameMatches.length * 25 +
			supportMatches.length * 4;

		return { product, eligible, score, index };
	});

	const best = candidates
		.filter((candidate) => candidate.eligible)
		.sort((a, b) => b.score - a.score || a.index - b.index)[0];

	return best?.product || null;
}

function findCatalogSearch(question, products) {
	const queryWords = meaningfulWords(question);
	if (!queryWords.length) return null;

	const searchableProducts = products.map((product) => ({
		product,
		searchable: normalize(`${product.name || ""} ${product.categoryLabel || ""} ${product.color || ""}`),
	}));
	const matchingWords = queryWords.filter((word) =>
		searchableProducts.some(({ searchable }) => includesTerm(searchable, word)),
	);
	if (!matchingWords.length) return null;

	const phrase = matchingWords.join(" ");
	const exactPhraseWorks = searchableProducts.some(({ searchable }) => searchable.includes(phrase));
	const searchValue = exactPhraseWorks ? phrase : matchingWords[0];

	return {
		intent: "catalog-search",
		to: `/search?q=${encodeURIComponent(searchValue)}`,
		message: `Showing catalog matches for “${searchValue}.”`,
	};
}

/**
 * Resolve a shopper's question to a deterministic in-app destination.
 * The function is intentionally side-effect free so it can be unit tested.
 */
export function resolveAssistantIntent(question, products = []) {
	const normalizedQuestion = normalize(question);

	if (!normalizedQuestion) {
		return {
			intent: "empty",
			to: null,
			message: "Ask me about a product, category, your cart, account, or store information.",
		};
	}

	const matchedProduct = findProduct(normalizedQuestion, products);
	if (matchedProduct) return productResult(matchedProduct);

	const routeIntent = ROUTE_INTENTS.find(({ terms }) =>
		terms.some((term) => includesTerm(normalizedQuestion, term)),
	);
	if (routeIntent) {
		return {
			intent: routeIntent.intent,
			to: routeIntent.to,
			message: routeIntent.message,
		};
	}

	const categoryMatch = categories.find((category) =>
		(CATEGORY_TERMS[category.slug] || [category.slug]).some((term) => includesTerm(normalizedQuestion, term)),
	);
	if (categoryMatch) {
		return {
			intent: "category",
			to: `/category/${categoryMatch.slug}`,
			message: `Opening ${categoryMatch.name.toLowerCase()}.`,
			category: categoryMatch.slug,
		};
	}

	const catalogSearch = findCatalogSearch(normalizedQuestion, products);
	if (catalogSearch) return catalogSearch;

	return {
		intent: "unknown",
		to: null,
		message: "I couldn't place that yet. Try a product name, door category, cart, account, shipping, or admin dashboard.",
	};
}

function QuestionAssistant({ products = [], cartCount = 0 }) {
	const navigate = useNavigate();
	const panelId = useId();
	const titleId = useId();
	const launcherRef = useRef(null);
	const inputRef = useRef(null);
	const [open, setOpen] = useState(false);
	const [question, setQuestion] = useState("");
	const [lastQuestion, setLastQuestion] = useState("");
	const [answer, setAnswer] = useState(
		"Ask where to find a product, category, your cart, account, or store information.",
	);

	const suggestedQuestions = useMemo(
		() =>
			SUGGESTIONS.map((suggestion) =>
				suggestion.label === "View my cart" && cartCount > 0
					? { ...suggestion, label: `View my cart (${cartCount})` }
					: suggestion,
			),
		[cartCount],
	);

	useEffect(() => {
		if (!open) return undefined;

		const focusTimer = window.setTimeout(() => inputRef.current?.focus(), 0);
		const closeOnEscape = (event) => {
			if (event.key !== "Escape") return;
			setOpen(false);
			window.requestAnimationFrame(() => launcherRef.current?.focus());
		};

		window.addEventListener("keydown", closeOnEscape);
		return () => {
			window.clearTimeout(focusTimer);
			window.removeEventListener("keydown", closeOnEscape);
		};
	}, [open]);

	const close = () => {
		setOpen(false);
		window.requestAnimationFrame(() => launcherRef.current?.focus());
	};

	const goToResult = (result) => {
		if (!result.to) return;

		navigate(result.to);
		window.requestAnimationFrame(() => {
			window.requestAnimationFrame(() => {
				const hash = result.to.includes("#") ? result.to.split("#")[1] : "";
				const target = hash ? document.getElementById(hash) : null;
				const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
				if (target) target.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
				else window.scrollTo({ top: 0, behavior: reduceMotion ? "auto" : "smooth" });
			});
		});
	};

	const ask = (value) => {
		const submittedQuestion = value.trim();
		const result = resolveAssistantIntent(submittedQuestion, products);
		setLastQuestion(submittedQuestion);
		setAnswer(result.message);
		setQuestion("");
		goToResult(result);
	};

	const submit = (event) => {
		event.preventDefault();
		ask(question);
	};

	return (
		<div className="question-assistant">
			{open && (
				<section
					id={panelId}
					className="question-assistant__panel"
					role="dialog"
					aria-modal="false"
					aria-labelledby={titleId}
				>
					<header className="question-assistant__header">
						<div className="question-assistant__identity">
							<span className="question-assistant__mark" aria-hidden="true">D</span>
							<div>
								<h2 id={titleId}>Ask DashDoor</h2>
								<p>Quick store guide</p>
							</div>
						</div>
						<button type="button" className="question-assistant__close" onClick={close} aria-label="Close Ask DashDoor">
							<X size={19} aria-hidden="true" />
						</button>
					</header>

					<div className="question-assistant__conversation" aria-live="polite" aria-atomic="true">
						{lastQuestion && <p className="question-assistant__question">{lastQuestion}</p>}
						<div className="question-assistant__answer">
							<span className="question-assistant__answer-mark" aria-hidden="true">D</span>
							<p>{answer}</p>
						</div>
					</div>

					<div className="question-assistant__suggestions" aria-label="Suggested questions">
						{suggestedQuestions.map((suggestion) => (
							<button key={suggestion.question} type="button" onClick={() => ask(suggestion.question)}>
								{suggestion.label}
								<ArrowRight size={13} aria-hidden="true" />
							</button>
						))}
					</div>

					<form className="question-assistant__form" onSubmit={submit}>
						<label className="question-assistant__sr-only" htmlFor={`${panelId}-input`}>
							Ask where to find something in the DashDoor store
						</label>
						<input
							ref={inputRef}
							id={`${panelId}-input`}
							value={question}
							onChange={(event) => setQuestion(event.target.value)}
							placeholder="Try “show me patio doors”"
							autoComplete="off"
						/>
						<button type="submit" disabled={!question.trim()} aria-label="Send question">
							<Send size={17} aria-hidden="true" />
						</button>
					</form>
					<p className="question-assistant__note">Store navigation only · no AI key required</p>
				</section>
			)}

			<button
				ref={launcherRef}
				type="button"
				className="question-assistant__launcher"
				onClick={() => setOpen((current) => !current)}
				aria-expanded={open}
				aria-controls={panelId}
				aria-label={open ? "Close Ask DashDoor" : "Open Ask DashDoor"}
			>
				{open ? <X size={23} aria-hidden="true" /> : <MessageCircle size={23} aria-hidden="true" />}
				<span className="question-assistant__launcher-label">Ask DashDoor</span>
			</button>
		</div>
	);
}

export default QuestionAssistant;
