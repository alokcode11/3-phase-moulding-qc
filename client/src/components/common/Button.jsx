import { LoaderCircle } from "lucide-react";
import "./Button.css";

function Button({
  children,
  type = "button",
  variant = "primary",
  loading = false,
  disabled = false,
  fullWidth = false,
  icon: Icon,
  className = "",
  ...props
}) {
  const buttonClasses = [
    "btn",
    `btn-${variant}`,
    fullWidth ? "btn-full" : "",
    className,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <button
      {...props}
      type={type}
      className={buttonClasses}
      disabled={disabled || loading}
      aria-busy={loading}
    >
      {loading ? (
        <LoaderCircle
          size={18}
          className="btn-spinner"
          aria-hidden="true"
        />
      ) : (
        Icon && <Icon size={18} aria-hidden="true" />
      )}

      <span>{children}</span>
    </button>
  );
}

export default Button;