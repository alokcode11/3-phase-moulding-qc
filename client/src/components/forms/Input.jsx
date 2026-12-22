import { useId, useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import "./Input.css";

function Input({
  label,
  id,
  type = "text",
  icon: Icon,
  error,
  required = false,
  className = "",
  ...props
}) {
  const generatedId = useId();

  const inputId = id || generatedId;

  const [showPassword, setShowPassword] =
    useState(false);

  const isPassword = type === "password";

  const inputType =
    isPassword && showPassword ? "text" : type;

  return (
    <div className={`input-group ${className}`}>
      {label && (
        <label
          htmlFor={inputId}
          className="input-label"
        >
          {label}

          {required && (
            <span
              className="input-required"
              aria-hidden="true"
            >
              *
            </span>
          )}
        </label>
      )}

      <div
        className={`input-wrapper ${
          error ? "input-invalid" : ""
        }`}
      >
        {Icon && (
          <Icon
            size={19}
            className="input-icon"
            aria-hidden="true"
          />
        )}

        <input
          {...props}
          id={inputId}
          type={inputType}
          required={required}
          className="input-control"
          aria-invalid={Boolean(error)}
          aria-describedby={
            error ? `${inputId}-error` : undefined
          }
        />

        {isPassword && (
          <button
            type="button"
            className="password-toggle"
            onClick={() =>
              setShowPassword((previous) => !previous)
            }
            aria-label={
              showPassword
                ? "Hide password"
                : "Show password"
            }
          >
            {showPassword ? (
              <EyeOff size={19} />
            ) : (
              <Eye size={19} />
            )}
          </button>
        )}
      </div>

      {error && (
        <p
          id={`${inputId}-error`}
          className="input-error"
          role="alert"
        >
          {error}
        </p>
      )}
    </div>
  );
}

export default Input;