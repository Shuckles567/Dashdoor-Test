import { ArrowRight, Check, Eye, EyeOff, LoaderCircle, LockKeyhole, Mail, UserRound } from "lucide-react";
import { useState } from "react";
import { Link, useLocation } from "react-router-dom";

function AuthPage({ mode, onAuthenticate }) {
	const isSignup = mode === "signup";
	const location = useLocation();
	const [showPassword, setShowPassword] = useState(false);
	const [isSubmitting, setIsSubmitting] = useState(false);
	const [form, setForm] = useState({ name: "", email: "", password: "", confirmPassword: "" });

	const update = (key) => (event) => setForm((current) => ({ ...current, [key]: event.target.value }));
	const submit = async (event) => {
		event.preventDefault();
		setIsSubmitting(true);
		try {
			await onAuthenticate(form, isSignup, location.state?.from || "/shop");
		} finally {
			setIsSubmitting(false);
		}
	};

	return (
		<div className="auth-page page-container">
			<div className="auth-visual"><img src="/door-commercial.svg" alt="A commercial glass entry door" /><div className="auth-visual-copy"><p className="eyebrow eyebrow-light">DashDoor / Trade account</p><h2>Good projects<br /><em>start here.</em></h2><p>Save your selections, track orders, and keep the details of every opening close.</p></div><span className="auth-visual-mark">DD/01</span></div>
			<div className="auth-form-wrap"><p className="eyebrow">{isSignup ? "Join DashDoor" : "Welcome back"}</p><h1>{isSignup ? <>Make room for<br /><em>better openings.</em></> : <>Good to<br /><em>see you.</em></>}</h1><p className="auth-intro">{isSignup ? "Create an account to save your project list and make repeat ordering easier." : "Sign in to pick up where you left off."}</p>
				<form className="auth-form" onSubmit={submit}>
					{isSignup && <label>Full name<div className="input-with-icon"><UserRound size={17} /><input value={form.name} onChange={update("name")} placeholder="Your name" required /></div></label>}
					<label>Email address<div className="input-with-icon"><Mail size={17} /><input type="email" value={form.email} onChange={update("email")} placeholder="you@example.com" required /></div></label>
					<label>Password<div className="input-with-icon"><LockKeyhole size={17} /><input type={showPassword ? "text" : "password"} value={form.password} onChange={update("password")} placeholder="••••••••" minLength={6} required /><button type="button" className="field-action" onClick={() => setShowPassword((current) => !current)} aria-label="Toggle password visibility">{showPassword ? <EyeOff size={17} /> : <Eye size={17} />}</button></div></label>
					{isSignup && <label>Confirm password<div className="input-with-icon"><LockKeyhole size={17} /><input type="password" value={form.confirmPassword} onChange={update("confirmPassword")} placeholder="••••••••" minLength={6} required /></div></label>}
					{isSignup && <div className="auth-benefit"><Check size={15} /><span>Trade accounts get faster access to repeat orders.</span></div>}
					<button type="submit" className="button button-primary auth-submit" disabled={isSubmitting}>{isSubmitting ? <><LoaderCircle className="spin" size={17} /> {isSignup ? "Creating account" : "Signing in"}</> : <>{isSignup ? "Create account" : "Sign in"} <ArrowRight size={17} /></>}</button>
				</form>
				<p className="auth-switch">{isSignup ? "Already have a DashDoor account?" : "New to DashDoor?"} <Link to={isSignup ? "/login" : "/signup"}>{isSignup ? "Sign in" : "Create an account"} <ArrowRight size={14} /></Link></p>
			</div>
		</div>
	);
}

export default AuthPage;
