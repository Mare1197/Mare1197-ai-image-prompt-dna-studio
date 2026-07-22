import type { HTMLAttributes, LabelHTMLAttributes } from "react";

export function FieldGroup(props: HTMLAttributes<HTMLDivElement>) {
  return <div className="field-group" {...props} />;
}

export function Field(props: HTMLAttributes<HTMLDivElement>) {
  return <div className="field" {...props} />;
}

export function FieldLabel(props: LabelHTMLAttributes<HTMLLabelElement>) {
  return <label {...props} />;
}

export function FieldDescription(props: HTMLAttributes<HTMLParagraphElement>) {
  return <p className="field-description" {...props} />;
}
