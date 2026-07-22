"use client";

import type { ButtonHTMLAttributes } from "react";
import { forwardRef } from "react";

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "default" | "quiet" | "dock";
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { className = "", variant = "default", ...props },
  ref,
) {
  const variantClass =
    variant === "dock"
      ? "dock-control"
      : variant === "quiet"
        ? "quiet-button"
        : "layer-button";

  return <button ref={ref} className={`${variantClass} ${className}`.trim()} {...props} />;
});
