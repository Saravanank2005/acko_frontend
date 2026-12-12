import React, { useCallback, useEffect, useState } from "react";
import "./api.js"; // ensures window.__claimdesk exists before destructuring
import { API_BASE } from "./api.js";
import { StatusChip, Banner } from "./components.jsx";

const { api, inr, fmtDT } = window.__claimdesk;

// ---------------------------------------------------------------------------
// Page: my claims
// ---------------------------------------------------------------------------

export function MyClaimsPage({ openClaim, goFile }) {
  const [policyNo, setPolicyNo] = useState(localStorage.getItem("cd_policy") || "");
  const [claims, setClaims] = useState(null);
  const [err, setErr] = useState("");

  const load = useCallback(async () => {
    if (!policyNo) return;
    try {
      const r = await api.get(`/api/claims?policy_no=${encodeURIComponent(policyNo)}`);
      setClaims(r.claims);
    } catch (e) { setErr(e.message); }
  }, [policyNo]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    const t = setInterval(load, 15000);
    return () => clearInterval(t);
  }, [load]);

  return (
    <div className="mx-auto max-w-2xl px-4 py-8">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-slate-900">My claims</h1>
        <button onClick={goFile} className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700">+ File a claim</button>
      </div>

      <form onSubmit={e => { e.preventDefault(); localStorage.setItem("cd_policy", policyNo); load(); }} className="mt-4 flex gap-2">
        <input value={policyNo} onChange={e => setPolicyNo(e.target.value)} placeholder="Your policy number, e.g. MP-1008"
          className="min-w-0 flex-1 rounded-lg border border-slate-300 px-3 py-2.5 text-sm uppercase focus:border-indigo-500 focus:outline-none" />
        <button className="rounded-lg bg-slate-800 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-700">Show</button>
      </form>

      {err && <div className="mt-4 text-sm text-rose-600">{err}</div>}

      {claims && claims.length === 0 && (
        <div className="mt-6 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center">
          <div className="text-3xl">🗂️</div>
          <h3 className="mt-2 font-semibold text-slate-700">No claims on this policy</h3>
          <p className="mt-1 text-sm text-slate-500">That's good news. If something did happen, file a claim and track it here.</p>
        </div>
      )}

      <div className="mt-5 space-y-3">
        {(claims || []).map((c, i) => (
          <button key={c.claim_id} onClick={() => openClaim(c.claim_id)} style={{ animationDelay: `${Math.min(i * 0.05, 0.3)}s` }}
            className="card card-hover rise flex w-full items-center justify-between p-4 text-left">
            <div>
              <div className="flex items-center gap-2 text-sm font-bold text-slate-900">{c.claim_id}
                <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-slate-500">{c.claim_type}</span>
              </div>
              <div className="mt-0.5 text-xs text-slate-500">{fmtDT(c.incident_date)} · {c.garage_name}</div>
            </div>
            <div className="text-right">
              {c.estimated_payable_inr != null && <div className="money text-base font-bold text-slate-900">{inr(c.estimated_payable_inr)}</div>}
              <StatusChipSmall status={c.status} />
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}

function StatusChipSmall({ status }) {
  const map = {
    DOCS_PENDING: "text-amber-700", MANUAL_REVIEW: "text-indigo-700", SENIOR_REVIEW: "text-purple-700",
    FAST_TRACK_APPROVED: "text-emerald-700", APPROVED: "text-emerald-700", SETTLED: "text-emerald-800",
    CUSTOMER_CONFIRMATION_PENDING: "text-sky-700", REJECT_RECOMMENDED: "text-rose-600",
    REJECTED: "text-rose-700", AUTO_CLOSED: "text-slate-500", WITHDRAWN: "text-slate-500",
  };
  return <div className={`text-[11px] font-medium ${map[status] || "text-slate-500"}`}>{status.replaceAll("_", " ").toLowerCase()}</div>;
}

// ---------------------------------------------------------------------------
// Page: claim detail — timeline, money, docs, photos
// ---------------------------------------------------------------------------

const TIMELINE_COPY = {
  FILED: ["Claim filed", "We've received your claim and it's in the queue."],
  ENGINE_DECISION: ["Automated assessment", "Our system assessed the claim and routed it to the right team."],
  STATUS_CHANGED: ["Status updated", "The claims team updated your claim."],
  NOTE: ["Note from the claims team", ""],
  PHOTO_ADDED: ["Photos added", "Damage photos were attached to the claim."],
  SLA_ACTION: ["Automated follow-up", ""],
  NCB_DECISION: ["No-claim bonus decision", "You decided how to proceed with this claim."],
};

const NEXT_STEPS = {
  DOCS_PENDING: "Upload or arrange the missing documents listed below. We'll remind you every 3 days if they're missing.",
  MANUAL_REVIEW: "A claims executive is reviewing your claim — nothing is needed from you right now.",
  SENIOR_REVIEW: "A senior reviewer is on it (usual for high-value, theft or major-damage claims).",
  FAST_TRACK_APPROVED: "Approved! The repair can go ahead at the network garage without paying upfront (cashless).",
  CUSTOMER_CONFIRMATION_PENDING: "Tell us below whether to proceed, given the no-claim-bonus trade-off.",
  REJECT_RECOMMENDED: "A specialist is double-checking the details. We'll confirm the outcome here first.",
  APPROVED: "Approved — the claims team will coordinate the payout or cashless repair.",
  SETTLED: "Done — this claim is paid and closed.",
  REJECTED: "This claim was not approved. The reason is in the timeline below.",
  AUTO_CLOSED: "Closed automatically because documents didn't arrive in time. Contact us to reopen.",
  WITHDRAWN: "You withdrew this claim. Your no-claim bonus stays intact.",
};

export function ClaimDetailPage({ claimId }) {
  const [data, setData] = useState(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [uploadErr, setUploadErr] = useState("");

  const load = useCallback(() => {
    api.get(`/api/claims/${claimId}`).then(setData).catch(e => setErr(e.message));
  }, [claimId]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    const t = setInterval(load, 10000);
    return () => clearInterval(t);
  }, [load]);

  if (err) return <div className="mx-auto max-w-2xl px-4 py-8 text-sm text-rose-600">{err}</div>;
  if (!data) return <div className="mx-auto max-w-2xl px-4 py-8 text-sm text-slate-400">Loading…</div>;

  const { claim, policy, garage, estimate, events, photos } = data;
  const engineReason = (claim.engine_reasons || [])[0];

  return (
    <div className="mx-auto max-w-2xl px-4 py-8">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">{claim.claim_id}</h1>
          <p className="text-xs text-slate-500">{claim.claim_type} · {policy.vehicle_make_model} · {garage.name}</p>
        </div>
        <StatusChip status={claim.status} />
      </div>

      {/* money card */}
      {claim.estimated_payable_inr != null && (
        <div className="rise-1 mt-4 rounded-2xl border border-emerald-200/80 bg-gradient-to-br from-emerald-500 to-emerald-600 p-5 text-white shadow-xl shadow-emerald-600/25">
          <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-100">Estimated payout</div>
          <div className="money mt-1 text-4xl font-extrabold">{inr(claim.estimated_payable_inr)}</div>
          {engineReason && <p className="mt-2 text-xs leading-relaxed text-emerald-50">{engineReason}</p>}
          <p className="mt-1 text-[10px] text-emerald-100/70">Estimate — final amount confirmed by the claims team.</p>
        </div>
      )}

      {/* what's next / action strip */}
      <div className="mt-4 rounded-xl bg-sky-50 p-4 text-sm leading-relaxed text-sky-900 ring-1 ring-sky-200">
        <b>What happens next:</b> {NEXT_STEPS[claim.status] || "We'll keep you posted here."}
      </div>

      {/* NCB advisory decision */}
      {claim.status === "CUSTOMER_CONFIRMATION_PENDING" && <NcbDecision claim={claim} onDone={load} busy={busy} setBusy={setBusy} />}

      {/* missing docs */}
      {(claim.missing_documents || []).length > 0 && (
        <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4">
          <div className="text-sm font-bold text-amber-900">📌 Documents we still need from you</div>
          <ul className="mt-2 space-y-1 text-sm text-amber-900">
            {claim.missing_documents.map(d => <li key={d}>• {d.replaceAll("_", " ").toLowerCase()}</li>)}
          </ul>
          <p className="mt-2 text-[11px] text-amber-700">Missing documents are the #1 reason claims get delayed. Photos count too — add them below.</p>
        </div>
      )}

      {/* photo uploader */}
      <div className="mt-4 rounded-xl border border-slate-200 p-4">
        <div className="text-sm font-semibold text-slate-800">Damage photos</div>
        {uploadErr && <div className="mt-2 rounded-lg bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 ring-1 ring-rose-200">{uploadErr}</div>}
        {photos.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-2">
            {photos.map(p => (
              <img key={p.id} src={`${API_BASE}/api/claims/${claim.claim_id}/photos/${p.id}`} alt="damage"
                className="h-20 w-20 rounded-lg object-cover ring-1 ring-slate-200" />
            ))}
          </div>
        )}
        <label className="mt-2 inline-flex cursor-pointer items-center gap-2 rounded-lg border border-dashed border-slate-300 px-3 py-2 text-xs font-medium text-slate-600 hover:border-indigo-400 hover:text-indigo-600">
          📷 {photos.length ? "Add more photos" : "Upload photos (counts as the PHOTOS document)"}
          <input type="file" accept="image/jpeg,image/png,image/webp" multiple className="hidden"
            onChange={async e => {
              setUploadErr("");
              for (const f of Array.from(e.target.files)) {
                try { await api.upload(`/api/claims/${claim.claim_id}/photos`, f); }
                catch (error) { setUploadErr(error.message); }
              }
              load();
            }} />
        </label>
      </div>

      {/* timeline */}
      <div className="mt-6">
        <h2 className="text-sm font-bold uppercase tracking-wide text-slate-500">Timeline</h2>
        <div className="mt-3 space-y-0">
          {events.map((e, i) => {
            const [title, sub] = TIMELINE_COPY[e.event_type] || [e.event_type, ""];
            return (
              <div key={i} className="relative flex gap-3 pb-5">
                {i < events.length - 1 && <div className="absolute left-[9px] top-5 h-full w-0.5 bg-slate-200" />}
                <div className={`relative mt-0.5 h-5 w-5 flex-none rounded-full ring-2 ring-white ${e.actor === "ENGINE" ? "bg-indigo-500" : e.actor === "OPS" ? "bg-slate-700" : e.actor === "SLA" ? "bg-amber-500" : "bg-emerald-500"}`} />
                <div className="min-w-0">
                  <div className="text-sm font-medium text-slate-800">
                    {e.event_type === "NOTE" ? `Note: ${e.detail.text}` : title}
                    {e.event_type === "STATUS_CHANGED" && <span className="text-slate-500"> → {String(e.detail.to).replaceAll("_", " ").toLowerCase()}</span>}
                  </div>
                  {e.event_type === "ENGINE_DECISION" && e.detail.reasons?.[0] &&
                    <div className="text-xs text-slate-500">{e.detail.reasons[0]}</div>}
                  <div className="text-[11px] text-slate-400">{fmtDT(e.created_at)}</div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function NcbDecision({ claim, onDone, busy, setBusy }) {
  const payload = claim.ncb_payload || {};
  return (
    <div className="mt-4 rounded-xl border border-sky-300 bg-sky-50 p-4">
      <div className="text-sm font-bold text-sky-900">🤔 Your no-claim bonus is at stake — you decide</div>
      <div className="mt-2 grid grid-cols-2 gap-3 text-center">
        <div className="rounded-lg bg-white p-3 ring-1 ring-sky-200">
          <div className="text-[11px] text-slate-500">Claim would pay</div>
          <div className="text-xl font-bold tabular-nums text-emerald-700">{inr(claim.estimated_payable_inr)}</div>
        </div>
        <div className="rounded-lg bg-white p-3 ring-1 ring-sky-200">
          <div className="text-[11px] text-slate-500">NCB you'd lose</div>
          <div className="text-xl font-bold tabular-nums text-rose-600">{inr(payload.ncb_stake_inr || "—")}</div>
        </div>
      </div>
      <div className="mt-3 flex gap-2">
        <button disabled={busy} onClick={async () => { setBusy(true); try { await api.post(`/api/claims/${claim.claim_id}/ncb-decision`, { decision: "PROCEED" }); onDone(); } finally { setBusy(false); } }}
          className="flex-1 rounded-lg bg-sky-600 px-3 py-2 text-sm font-semibold text-white hover:bg-sky-700 disabled:opacity-50">Proceed with claim</button>
        <button disabled={busy} onClick={async () => { setBusy(true); try { await api.post(`/api/claims/${claim.claim_id}/ncb-decision`, { decision: "WITHDRAW" }); onDone(); } finally { setBusy(false); } }}
          className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50">Don't claim — keep my bonus</button>
      </div>
    </div>
  );
}
