"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import type { Mutation } from "@/lib/developer-database/mutations";
type Field = {
  name: string;
  label: string;
  value?: string;
  multiline?: boolean;
  required?: boolean;
  maxLength?: number;
  type?: "text" | "url";
};
export function DatabaseEditForm({
  label,
  fields = [],
  payload,
  confirmation,
  disabled = false,
}: {
  label: string;
  fields?: Field[];
  payload: Record<string, unknown>;
  confirmation?: string;
  disabled?: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [confirm, setConfirm] = useState(false);
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || disabled) return;
    setBusy(true);
    setMessage("");
    const values = Object.fromEntries(new FormData(event.currentTarget));
    try {
      const response = await fetch("/api/developer/database", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...payload,
          ...values,
          ...(confirmation ? { confirmed: confirm } : {}),
        } as Mutation),
      });
      if (!response.ok) {
        const result = await response.json();
        throw new Error(result.error ?? "Unable to save changes.");
      }
      setMessage("Saved.");
      setConfirm(false);
      router.refresh();
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Unable to save changes.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="database-edit-form" onSubmit={submit}>
      {fields.map((f) => (
        <label key={f.name}>
          {f.label}
          {f.multiline ? (
            <textarea
              name={f.name}
              defaultValue={f.value}
              maxLength={f.maxLength ?? 1000}
            />
          ) : (
            <input
              type={f.type ?? "text"}
              name={f.name}
              defaultValue={f.value}
              required={f.required ?? true}
              maxLength={f.maxLength ?? 180}
            />
          )}
        </label>
      ))}
      {confirmation && (
        <label className="database-confirm">
          <input
            type="checkbox"
            checked={confirm}
            onChange={(e) => setConfirm(e.target.checked)}
          />
          <span>{confirmation}</span>
        </label>
      )}
      <button
        disabled={disabled || busy || Boolean(confirmation && !confirm)}
        type="submit"
      >
        {busy ? "Saving…" : label}
      </button>
      <span role="status" aria-live="polite">
        {message}
      </span>
    </form>
  );
}
