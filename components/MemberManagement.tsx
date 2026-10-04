"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, type ReactNode, useMemo, useState } from "react";
import { Check, ShieldCheck, UserPlus, Users } from "lucide-react";

export type DeveloperMember = {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  isActive: boolean;
  isDeveloper: boolean;
  createdAt: string;
};

type Notice = { tone: "success" | "error"; text: string } | null;

export function MemberManagement({ initialMembers, currentUserEmail, children }: Readonly<{
  initialMembers: DeveloperMember[];
  currentUserEmail: string;
  children?: ReactNode;
}>) {
  const router = useRouter();
  const [members, setMembers] = useState(initialMembers);
  const [form, setForm] = useState({ firstName: "", lastName: "", email: "" });
  const [saving, setSaving] = useState(false);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice>(null);
  const activeCount = useMemo(() => members.filter(member => member.isActive).length, [members]);

  async function addMember(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setNotice(null);
    try {
      const response = await fetch("/api/developer/members", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const payload = await readMemberResponse(response);
      if (!response.ok || !payload.member) throw new Error(payload.error ?? "Member could not be added.");
      setMembers(current => [payload.member!, ...current]);
      setForm({ firstName: "", lastName: "", email: "" });
      router.refresh();
      setNotice({ tone: "success", text: `${payload.member.firstName} can now sign in with Google using ${payload.member.email}.` });
    } catch (error) {
      setNotice({ tone: "error", text: error instanceof Error ? error.message : "Member could not be added." });
    } finally {
      setSaving(false);
    }
  }

  async function setMemberActive(member: DeveloperMember) {
    setUpdatingId(member.id);
    setNotice(null);
    try {
      const response = await fetch("/api/developer/members", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ memberId: member.id, isActive: !member.isActive }),
      });
      const payload = await readMemberResponse(response);
      if (!response.ok || !payload.member) throw new Error(payload.error ?? "Member access could not be updated.");
      setMembers(current => current.map(item => item.id === payload.member!.id ? payload.member! : item));
      router.refresh();
      setNotice({
        tone: "success",
        text: payload.member.isActive
          ? `${payload.member.firstName}'s access has been restored.`
          : `${payload.member.firstName}'s access has been deactivated.`,
      });
    } catch (error) {
      setNotice({ tone: "error", text: error instanceof Error ? error.message : "Member access could not be updated." });
    } finally {
      setUpdatingId(null);
    }
  }

  return (
    <main className="developer-members">
      <header className="developer-page-heading">
        <p className="developer-kicker">Private beta access</p>
        <h1>Member management</h1>
        <p>Add approved users and control who can sign in to Becquerel.</p>
      </header>

      {notice ? (
        <div className={`member-notice ${notice.tone}`} role={notice.tone === "error" ? "alert" : "status"}>
          {notice.tone === "success" ? <Check size={17} aria-hidden="true" /> : null}
          <span>{notice.text}</span>
        </div>
      ) : null}

      {children}
      <div className="member-management-grid">
        <form className="member-add-card" onSubmit={addMember}>
          <div className="member-card-heading">
            <span className="member-card-icon"><UserPlus size={20} aria-hidden="true" /></span>
            <div>
              <h2>Add a member</h2>
              <p>Approve a Google account for private beta access.</p>
            </div>
          </div>

          <div className="member-name-fields">
            <label>
              <span>First name</span>
              <input
                autoComplete="given-name"
                maxLength={80}
                required
                value={form.firstName}
                onChange={event => setForm(current => ({ ...current, firstName: event.target.value }))}
                placeholder="Tanner"
              />
            </label>
            <label>
              <span>Last name</span>
              <input
                autoComplete="family-name"
                maxLength={80}
                required
                value={form.lastName}
                onChange={event => setForm(current => ({ ...current, lastName: event.target.value }))}
                placeholder="Nielson"
              />
            </label>
          </div>
          <label>
            <span>Email</span>
            <input
              autoComplete="email"
              inputMode="email"
              maxLength={320}
              required
              type="email"
              value={form.email}
              onChange={event => setForm(current => ({ ...current, email: event.target.value }))}
              placeholder="name@example.com"
            />
          </label>

          <button className="member-primary-action" disabled={saving} type="submit">
            <UserPlus size={17} aria-hidden="true" />
            {saving ? "Adding member…" : "Add member"}
          </button>
          <p className="member-form-note">
            No invitation email is sent. The member signs in with Google using this exact email address.
          </p>
        </form>

        <section className="member-list-card" aria-labelledby="member-list-heading">
          <div className="member-card-heading member-list-heading">
            <span className="member-card-icon"><Users size={20} aria-hidden="true" /></span>
            <div>
              <h2 id="member-list-heading">Approved members</h2>
              <p>{activeCount} active · {members.length} total</p>
            </div>
          </div>

          <div className="member-list">
            {members.map(member => {
              const isCurrentUser = member.email.toLowerCase() === currentUserEmail.toLowerCase();
              return (
                <article className="member-row" key={member.id}>
                  <span className="member-avatar" aria-hidden="true">{member.firstName.charAt(0)}{member.lastName.charAt(0)}</span>
                  <div className="member-identity">
                    <div>
                      <Link href={`/developer/members/${member.id}`}><strong>{member.firstName} {member.lastName}</strong></Link>
                      {isCurrentUser ? <small>You</small> : null}
                      {member.isDeveloper ? <small className="developer-badge"><ShieldCheck size={12} aria-hidden="true" /> Developer</small> : null}
                    </div>
                    <span>{member.email}</span>
                    <time dateTime={member.createdAt}>Added {new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric" }).format(new Date(member.createdAt))}</time>
                  </div>
                  <div className="member-access-control">
                    <span className={`member-status ${member.isActive ? "active" : "inactive"}`}>{member.isActive ? "Active" : "Inactive"}</span>
                    <button
                      disabled={updatingId === member.id || isCurrentUser}
                      onClick={() => setMemberActive(member)}
                      title={isCurrentUser ? "You cannot deactivate your own access" : undefined}
                      type="button"
                    >
                      {updatingId === member.id ? "Updating…" : member.isActive ? "Deactivate" : "Reactivate"}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      </div>
    </main>
  );
}

async function readMemberResponse(response: Response) {
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) {
    throw new Error("The member service is unavailable. Refresh the page and try again.");
  }
  return response.json() as Promise<{ member?: DeveloperMember; error?: string }>;
}
