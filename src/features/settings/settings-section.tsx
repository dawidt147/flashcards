import type { ReactNode } from "react";

export function SettingsSection({
  title,
  body,
  children,
}: {
  title: string;
  body?: string;
  children: ReactNode;
}) {
  return (
    <section className="rounded-xl border border-line bg-surface">
      <div className="border-b border-line px-5 py-4 sm:px-6">
        <h2 className="font-semibold tracking-tight">{title}</h2>
        {body ? <p className="mt-0.5 text-sm text-muted">{body}</p> : null}
      </div>
      <div className="p-5 sm:p-6">{children}</div>
    </section>
  );
}
