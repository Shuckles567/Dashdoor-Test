import { AlertCircle, Check, X } from "lucide-react";

function Toast({ toast, onDismiss }) {
	if (!toast) return null;

	const isError = toast.type === "error";

	return (
		<div className={`toast ${isError ? "toast-error" : "toast-success"}`} role="status">
			<span className="toast-icon">{isError ? <AlertCircle size={17} /> : <Check size={17} />}</span>
			<span>{toast.message}</span>
			<button className="icon-button toast-close" onClick={onDismiss} aria-label="Dismiss notification">
				<X size={15} />
			</button>
		</div>
	);
}

export default Toast;
