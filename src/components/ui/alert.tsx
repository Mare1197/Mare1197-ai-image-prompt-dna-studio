import type { HTMLAttributes } from "react";

export function Alert({ className = "", ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={`notice-alert ${className}`.trim()} role="note" {...props} />;
}

export function AlertTitle(props: HTMLAttributes<HTMLHeadingElement>) {
  return <h3 {...props} />;
}

export function AlertDescription(props: HTMLAttributes<HTMLParagraphElement>) {
  return <p {...props} />;
}
