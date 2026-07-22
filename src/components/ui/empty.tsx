import type { HTMLAttributes } from "react";

export function Empty({ className = "", ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={`empty-state ${className}`.trim()} {...props} />;
}

export function EmptyTitle(props: HTMLAttributes<HTMLHeadingElement>) {
  return <h3 {...props} />;
}

export function EmptyDescription(props: HTMLAttributes<HTMLParagraphElement>) {
  return <p {...props} />;
}
