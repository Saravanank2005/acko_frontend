import React, { useEffect, useMemo, useState } from "react";
import "./api.js"; // ensures window.__claimdesk exists before destructuring

const { api, inr, fmtDT } = window.__claimdesk;

// ---------------------------------------------------------------------------
// Shared bits
// ---------------------------------------------------------------------------

export function StatusChip({ status, size = "sm" }) {
  const styles = {
    DOCS_PENDING: "bg-amber-100 text-amber-800 ring-amber-200",
    MANUAL_REVIEW: "bg-indigo-100 text-indigo-800 ring-indigo-200",
    SENIOR_REVIEW: "bg-purple-100 text-purple-800 ring-purple-200",
    FAST_TRACK_APPROVED: "bg-emerald-100 text-emerald-800 ring-emerald-200",
    APPROVED: "bg-emerald-100 text-emerald-800 ring-emerald-200",
    SETTLED: "bg-emerald-600 text-white ring-emerald-600",
    CUSTOMER_CONFIRMATION_PENDING: "bg-sky-100 text-sky-800 ring-sky-200",
    REJECT_RECOMMENDED: "bg-rose-100 text-rose-800 ring-rose-200",
    REJECTED: "bg-rose-600 text-white ring-rose-600",
    AUTO_CLOSED: "bg-slate-200 text-slate-700 ring-slate-300",
    WITHDRAWN: "bg-slate-100 text-slate-500 ring-slate-200",
  };
  const labels = {
    DOCS_PENDING: "Documents pending",
    MANUAL_REVIEW: "Under manual review",
    SENIOR_REVIEW: "With senior reviewer",
    FAST_TRACK_APPROVED: "Fast-track approved",
    CUSTOMER_CONFIRMATION_PENDING: "Your confirmation needed",
    REJECT_RECOMMENDED: "Specialist reviewing",
    AUTO_CLOSED: "Auto-closed",
  };
  return (
    <span className={`inline-flex items-center rounded-full ring-1 font-medium ${styles[status] || "bg-slate-100 text-slate-700 ring-slate-200"} ${size === "xs" ? "px-2 py-0.5 text-[11px]" : "px-2.5 py-1 text-xs"}`}>
      {labels[status] || status.replaceAll("_", " ").toLowerCase()}
    </span>
  );
}

export function Empty({ icon = "📭", title, children }) {
  return (
    <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center">
      <div className="text-3xl">{icon}</div>
      <h3 className="mt-2 font-semibold text-slate-700">{title}</h3>
      <p className="mx-auto mt-1 max-w-md text-sm text-slate-500">{children}</p>
    </div>
  );
}

export function Banner({ kind = "error", children }) {
  const styles = {
    error: "bg-rose-50 text-rose-800 ring-rose-200",
    info: "bg-sky-50 text-sky-800 ring-sky-200",
    warn: "bg-amber-50 text-amber-900 ring-amber-200",
  };
  return <div className={`rounded-lg px-4 py-3 text-sm ring-1 ${styles[kind]}`}>{children}</div>;
}

// ---------------------------------------------------------------------------
// Page: file a claim (the worst-day-of-your-month flow)
// ---------------------------------------------------------------------------

const CLAIM_TYPES = [
  { id: "accident", label: "Accident", icon: "💥", hint: "Collision or impact damage" },
  { id: "glass", label: "Glass only", icon: "🪟", hint: "Windshield or window damage" },
  { id: "flood", label: "Flood", icon: "🌊", hint: "Water damage or natural calamity" },
  { id: "theft", label: "Theft", icon: "🕵️", hint: "Vehicle stolen" },
];

const DOCS_INFO = {
  RC: "Vehicle registration certificate (RC book)",
  DRIVING_LICENCE: "Driving licence of the driver at the time",
  REPAIR_ESTIMATE: "Itemised repair estimate from the garage",
  PHOTOS: "Photos of the damage",
  FIR: "FIR copy from the police",
  BOTH_KEYS: "Both keys of the vehicle",
};

const CAUSES = [
  { id: "collision", label: "Collision / impact" },
  { id: "mechanical_breakdown", label: "Mechanical breakdown" },
  { id: "electrical_breakdown", label: "Electrical breakdown" },
  { id: "wear_and_tear", label: "Wear and tear" },
];

const STEPS = ["Policy", "Incident", "Garage & docs", "Estimate", "Photos", "Review"];

export function FileClaimPage({ goClaim }) {
  // step state
  const [step, setStep] = useState(0);
  const [error, setError] = useState("");

  // step 1 — identity
  const [policyNo, setPolicyNo] = useState("");
  const [regNo, setRegNo] = useState("");
  const [policy, setPolicy] = useState(null);

  // step 2 — incident
  const [claimType, setClaimType] = useState("accident");
  const [incidentDate, setIncidentDate] = useState("");
  const [description, setDescription] = useState("");
  const [lic, setLic] = useState(true);
  const [alcohol, setAlcohol] = useState(false);
  const [commercial, setCommercial] = useState(false);
  const [cause, setCause] = useState("collision");

  // step 3 — garage + docs
  const [garages, setGarages] = useState([]);
  const [garageId, setGarageId] = useState("");
  const [docs, setDocs] = useState({});

  // step 4 — estimate
  const [lines, setLines] = useState([{ item: "", part_type: "plastic", amount_inr: "" }]);
  const [preview, setPreview] = useState(null);

  // step 5 — photos
  const [photos, setPhotos] = useState([]);

  // review/submit
  const [submitting, setSubmitting] = useState(false);

  const requiredDocs = useMemo(() => ({
    accident: ["RC", "DRIVING_LICENCE", "REPAIR_ESTIMATE", "PHOTOS"],
    theft: ["RC", "DRIVING_LICENCE", "FIR", "BOTH_KEYS"],
    flood: ["RC", "PHOTOS", "REPAIR_ESTIMATE"],
    glass: ["RC", "PHOTOS", "REPAIR_ESTIMATE"],
  }[claimType] || []), [claimType]);

  useEffect(() => { api.get("/api/garages").then(r => setGarages(r.garages)).catch(() => {}); }, []);

  async function identify(e) {
    e.preventDefault();
    setError("");
    try {
      const p = await api.get(`/api/policies/${encodeURIComponent(policyNo.trim())}?reg_no=${encodeURIComponent(regNo.trim())}`);
      setPolicy(p);
      setStep(1);
    } catch (err) {
      setError(err.message + " — check both numbers on your policy document.");
    }
  }

  // Money Math, Up Front — the differentiator. Same math as the engine:
  // depreciation by part type (+car age for metal) minus ₹1,000, floored at 0.
  const math = useMemo(() => {
    if (!policy) return null;
    const reg = policy.first_registration_date;
    const inc = incidentDate;
    let ageMonths = 0;
    if (reg && inc) {
      const r = new Date(reg), i = new Date(inc);
      ageMonths = Math.max(0, (i.getFullYear() - r.getFullYear()) * 12 + (i.getMonth() - r.getMonth()) - (i.getDate() < r.getDate() ? 1 : 0));
    }
    const rateFor = (pt) => {
      if (pt === "metal") {
        const bands = [[6, 0], [12, .05], [24, .10], [36, .15], [48, .25], [60, .35]];
        for (const [up, rate] of bands) if (ageMonths <= up) return rate;
        return .40;
      }
      return { plastic: .5, rubber: .5, fibreglass: .3, glass: 0, paint: .25, labour: 0, total: 0 }[pt] ?? .5;
    };
    const zeroDep = policy.zero_dep_addon === 1 || policy.zero_dep_addon === true;
    const detailed = lines.filter(l => l.item && l.amount_inr !== "" && !isNaN(+l.amount_inr)).map(l => {
      const rate = zeroDep ? 0 : rateFor(l.part_type);
      const net = Math.round(+l.amount_inr * (1 - rate));
      return { ...l, rate, net };
    });
    const gross = detailed.reduce((s, l) => s + +l.amount_inr, 0);
    const payable = Math.max(0, detailed.reduce((s, l) => s + l.net, 0) - 1000);
    const ncbStake = Math.round((policy.ncb_percent || 0) * (policy.base_od_premium_inr || 0) / 100);
    return { detailed, gross, payable, ncbStake, zeroDep, ageMonths, isTheft: claimType === "theft" };
  }, [lines, policy, incidentDate, claimType]);

  const garage = garages.find(g => g.garage_id === garageId);
  const missingDocs = requiredDocs.filter(d => !docs[d] && d !== "PHOTOS");

  function toggleDoc(d) { setDocs(prev => ({ ...prev, [d]: !prev[d] })); }

  async function submit() {
    setSubmitting(true); setError("");
    try {
      const body = {
        claim_id: "CL-" + Date.now().toString().slice(-6),
        policy_no: policy.policy_no,
        claim_type: claimType,
        incident_date: incidentDate,
        reported_at: new Date().toISOString().slice(0, 19),
        garage_id: garageId,
        description,
        declarations: {
          driver_had_valid_licence: lic, alcohol_involved: alcohol,
          commercial_use: commercial, cause,
        },
        documents_submitted: [...Object.keys(docs).filter(d => docs[d]), ...(photos.length ? ["PHOTOS"] : [])],
        estimate: lines.filter(l => l.item && l.amount_inr !== "").map(l => ({
          item: l.item, part_type: l.part_type, amount_inr: +l.amount_inr,
        })),
      };
      const res = await api.post("/api/claims", body);
      // attach photos to the created claim
      for (const f of photos) {
        await api.upload(`/api/claims/${res.claim_id}/photos`, f);
      }
      goClaim(res.claim_id);
    } catch (err) {
      setError(err.message);
      setSubmitting(false);
    }
  }

  const stepValid = [
    policyNo && regNo,
    incidentDate && description.trim().length >= 10,
    garageId,
    claimType === "theft" || lines.some(l => l.item && l.amount_inr !== ""),
    photos.length > 0,
    true,
  ][step];

  return (
    <div className="mx-auto max-w-2xl px-4 py-8">
      <div className="rise">
        <h1 className="bg-gradient-to-br from-slate-900 via-slate-800 to-indigo-900 bg-clip-text text-3xl font-extrabold tracking-tight text-transparent">File a claim</h1>
        <p className="mt-1.5 text-sm font-medium text-slate-500">Five short steps. We'll show you the money before you commit. 💸</p>
      </div>

      {/* stepper */}
      <ol className="mt-6 flex items-center gap-1 text-[11px] font-medium">
        {STEPS.map((s, i) => (
          <li key={s} className={`flex items-center gap-1 ${i === step ? "text-indigo-700" : i < step ? "text-emerald-600" : "text-slate-400"}`}>
            <span className={`grid h-5 w-5 place-items-center rounded-full ring-1 ${i === step ? "bg-indigo-600 text-white ring-indigo-600" : i < step ? "bg-emerald-100 ring-emerald-300" : "bg-white ring-slate-300"}`}>
              {i < step ? "✓" : i + 1}
            </span>
            <span className="hidden sm:inline">{s}</span>
            {i < STEPS.length - 1 && <span className="mx-1 text-slate-300">→</span>}
          </li>
        ))}
      </ol>

      {error && <div className="mt-4"><Banner kind="error">{error}</Banner></div>}

      {/* STEP 0 — identity */}
      {step === 0 && (
        <form onSubmit={identify} className="mt-6 space-y-4">
          <div>
            <label className="text-sm font-medium text-slate-700">Policy number</label>
            <input value={policyNo} onChange={e => setPolicyNo(e.target.value)} placeholder="MP-1001"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-lg uppercase tracking-wide focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200 focus:outline-none" />
          </div>
          <div>
            <label className="text-sm font-medium text-slate-700">Vehicle registration</label>
            <input value={regNo} onChange={e => setRegNo(e.target.value)} placeholder="KA-01-AB-1234"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-lg uppercase tracking-wide focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200 focus:outline-none" />
          </div>
          <button className="w-full rounded-lg bg-indigo-600 px-4 py-3 font-semibold text-white hover:bg-indigo-700 disabled:opacity-40" disabled={!policyNo || !regNo}>
            Find my policy
          </button>
        </form>
      )}

      {/* STEP 1 — incident */}
      {step === 1 && (
        <div className="mt-6 space-y-5">
          <div className="rounded-xl bg-slate-50 p-4 ring-1 ring-slate-200">
            <div className="text-sm font-semibold text-slate-900">{policy.holder_first_name}'s {policy.vehicle_make_model}</div>
            <div className="text-xs text-slate-500">{policy.policy_no} · {policy.vehicle_reg_no} · covered till {fmtDT(policy.end_date)}</div>
          </div>
          <div>
            <label className="text-sm font-medium text-slate-700">What happened?</label>
            <div className="mt-2 grid grid-cols-2 gap-2">
              {CLAIM_TYPES.map(t => (
                <button key={t.id} type="button" onClick={() => setClaimType(t.id)}
                  className={`rounded-xl border p-3 text-left ${claimType === t.id ? "border-indigo-500 bg-indigo-50 ring-1 ring-indigo-400" : "border-slate-200 hover:border-slate-300"}`}>
                  <div className="text-lg">{t.icon}</div>
                  <div className="text-sm font-semibold text-slate-800">{t.label}</div>
                  <div className="text-[11px] text-slate-500">{t.hint}</div>
                </button>
              ))}
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="text-sm font-medium text-slate-700">Date of incident</label>
              <input type="date" value={incidentDate} max="2026-12-12" onChange={e => setIncidentDate(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200 focus:outline-none" />
            </div>
            <div>
              <label className="text-sm font-medium text-slate-700">Primary cause</label>
              <select value={cause} onChange={e => setCause(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200 focus:outline-none">
                {CAUSES.map(c => <option key={c.id} value={c.id}>{c.label}</option>)}
              </select>
            </div>
          </div>
          <div>
            <label className="text-sm font-medium text-slate-700">Describe what happened <span className="font-normal text-slate-400">(a sentence or two)</span></label>
            <textarea rows={3} value={description} onChange={e => setDescription(e.target.value)}
              placeholder="e.g. Reversed into a pole in a parking lot; rear bumper cracked."
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200 focus:outline-none" />
          </div>
          <fieldset className="rounded-xl border border-slate-200 p-4">
            <legend className="px-1 text-xs font-semibold uppercase tracking-wide text-slate-500">A few required declarations</legend>
            <div className="space-y-2.5 text-sm">
              <label className="flex items-center gap-2"><input type="checkbox" checked={lic} onChange={e => setLic(e.target.checked)} className="h-4 w-4" /> The driver had a valid licence</label>
              <label className="flex items-center gap-2"><input type="checkbox" checked={alcohol} onChange={e => setAlcohol(e.target.checked)} className="h-4 w-4" /> Alcohol or drugs were involved</label>
              <label className="flex items-center gap-2"><input type="checkbox" checked={commercial} onChange={e => setCommercial(e.target.checked)} className="h-4 w-4" /> The car was being used commercially (e.g. as a taxi)</label>
            </div>
            <p className="mt-2 text-[11px] leading-relaxed text-slate-400">Answered honestly, these protect you — false declarations can void the claim entirely.</p>
          </fieldset>
          <NavButtons onBack={() => setStep(0)} onNext={() => setStep(2)} nextDisabled={!stepValid} />
        </div>
      )}

      {/* STEP 2 — garage & docs */}
      {step === 2 && (
        <div className="mt-6 space-y-5">
          <div>
            <label className="text-sm font-medium text-slate-700">Where will the car be repaired?</label>
            <div className="mt-2 grid gap-2">
              {garages.map(g => (
                <button key={g.garage_id} type="button" onClick={() => setGarageId(g.garage_id)}
                  className={`flex items-center justify-between rounded-xl border px-4 py-3 text-left ${garageId === g.garage_id ? "border-indigo-500 bg-indigo-50 ring-1 ring-indigo-400" : "border-slate-200 hover:border-slate-300"}`}>
                  <div>
                    <div className="text-sm font-semibold text-slate-800">{g.name}</div>
                    <div className="text-[11px] text-slate-500">{g.city} · {g.garage_id}</div>
                  </div>
                  <span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${g.network ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-800"}`}>
                    {g.network ? "Network · cashless" : "Out-of-network · pay & reclaim"}
                  </span>
                </button>
              ))}
            </div>
          </div>
          <div>
            <label className="text-sm font-medium text-slate-700">Which documents do you have handy?</label>
            <p className="text-[11px] text-slate-400">Tick what you can arrange — missing items can be added later.</p>
            <div className="mt-2 space-y-2">
              {requiredDocs.filter(d => d !== "PHOTOS").map(d => (
                <label key={d} className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 ${docs[d] ? "border-indigo-400 bg-indigo-50" : "border-slate-200"}`}>
                  <input type="checkbox" checked={!!docs[d]} onChange={() => toggleDoc(d)} className="mt-0.5 h-4 w-4" />
                  <div>
                    <div className="text-sm font-semibold text-slate-800">{d.replaceAll("_", " ")}</div>
                    <div className="text-[11px] text-slate-500">{DOCS_INFO[d]}</div>
                  </div>
                </label>
              ))}
            </div>
          </div>
          <NavButtons onBack={() => setStep(1)} onNext={() => setStep(3)} nextDisabled={!stepValid} />
        </div>
      )}

      {/* STEP 3 — estimate + money math */}
      {step === 3 && (
        <div className="mt-6 space-y-5">
          <div>
            <label className="text-sm font-medium text-slate-700">Repair estimate lines</label>
            <p className="text-[11px] text-slate-400">From the garage — or add them later if you don't have them yet.</p>
            <div className="mt-2 space-y-2">
              {lines.map((l, i) => (
                <div key={i} className="flex gap-2">
                  <input placeholder="Part / work" value={l.item} onChange={e => setLines(lines.map((x, j) => j === i ? { ...x, item: e.target.value } : x))}
                    className="min-w-0 flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none" />
                  <select value={l.part_type} onChange={e => setLines(lines.map((x, j) => j === i ? { ...x, part_type: e.target.value } : x))}
                    className="rounded-lg border border-slate-300 bg-white px-2 py-2 text-sm focus:outline-none">
                    {["plastic", "metal", "glass", "paint", "labour", "rubber", "fibreglass"].map(p => <option key={p}>{p}</option>)}
                  </select>
                  <input type="number" min="0" placeholder="₹" value={l.amount_inr} onChange={e => setLines(lines.map((x, j) => j === i ? { ...x, amount_inr: e.target.value } : x))}
                    className="w-24 rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none" />
                  {lines.length > 1 && <button type="button" onClick={() => setLines(lines.filter((_, j) => j !== i))} className="px-2 text-slate-400 hover:text-rose-500">✕</button>}
                </div>
              ))}
              <button type="button" onClick={() => setLines([...lines, { item: "", part_type: "plastic", amount_inr: "" }])}
                className="rounded-lg border border-dashed border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-600 hover:border-indigo-400 hover:text-indigo-600">+ Add line</button>
            </div>
          </div>
          {math && math.detailed.length > 0 && (
            <div className="pop rounded-2xl border border-emerald-200/80 bg-gradient-to-br from-emerald-50 via-white to-emerald-50/50 p-5 shadow-lg shadow-emerald-500/10">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-sm font-bold text-emerald-900">💰 See your money first</div>
                <span className="rounded-full bg-emerald-600/10 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-emerald-700">live estimate</span>
              </div>
              <div className="mt-3 space-y-2 text-sm">
                {math.detailed.map((l, i) => (
                  <div key={i} className="flex items-center justify-between rounded-lg bg-white/60 px-3 py-2 text-slate-700 ring-1 ring-emerald-100/60">
                    <span>{l.item} <span className="text-xs text-slate-400">({l.part_type}{l.rate > 0 ? `, −${Math.round(l.rate * 100)}% dep` : ", no depreciation"})</span></span>
                    <span className="money font-bold">{inr(l.net)}</span>
                  </div>
                ))}
                <div className="flex justify-between px-3 pt-1 text-slate-600"><span>Compulsory deductible</span><span className="money">− {inr(1000)}</span></div>
                <div className="flex items-baseline justify-between rounded-xl bg-gradient-to-r from-emerald-600 to-emerald-500 px-4 py-3 text-white shadow-md shadow-emerald-600/25">
                  <span className="text-sm font-bold">Estimated payout</span>
                  <span className="money text-2xl font-extrabold">{inr(math.payable)}</span>
                </div>
              </div>
              {math.ncbStake > 0 && math.payable < math.ncbStake && (
                <div className="mt-3 rounded-xl bg-amber-100/90 p-3.5 text-xs leading-relaxed text-amber-900 ring-1 ring-amber-300">
                  ⚠️ <b>Think it through:</b> this claim pays about {inr(math.payable)}, but claiming would reset your {policy.ncb_percent}% no-claim bonus — worth about <b>{inr(math.ncbStake)}</b> at renewal. That's more than the claim pays. You decide; we'll ask again after filing.
                </div>
              )}
              <p className="mt-2.5 px-1 text-[10px] text-slate-400">Estimate only — the final amount is confirmed by the claims team. {math.zeroDep ? "Zero-dep add-on active: no depreciation." : `Metal parts depreciate by car age (${math.ageMonths} months).`}</p>
            </div>
          )}
          <NavButtons onBack={() => setStep(2)} onNext={() => setStep(4)} nextDisabled={!stepValid} />
        </div>
      )}

      {/* STEP 4 — photos */}
      {step === 4 && (
        <div className="mt-6 space-y-4">
          <div>
            <label className="text-sm font-medium text-slate-700">Photos of the damage <span className="text-rose-500">*</span></label>
            <p className="text-[11px] text-slate-400">Required. Clear photos of every damaged area speed up your claim.</p>
            <label className="mt-2 flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 px-4 py-8 text-center hover:border-indigo-400 hover:bg-indigo-50/50">
              <span className="text-2xl">📷</span>
              <span className="mt-1 text-sm font-medium text-slate-600">Tap to add photos</span>
              <span className="text-[11px] text-slate-400">JPG / PNG / WebP, up to 5 MB each</span>
              <input type="file" accept="image/jpeg,image/png,image/webp" multiple className="hidden"
                onChange={e => setPhotos(prev => [...prev, ...Array.from(e.target.files)])} />
            </label>
            {photos.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-2">
                {photos.map((f, i) => (
                  <div key={i} className="flex items-center gap-1.5 rounded-full bg-slate-100 py-1 pl-3 pr-1.5 text-xs text-slate-700">
                    {f.name.length > 22 ? f.name.slice(0, 22) + "…" : f.name}
                    <button onClick={() => setPhotos(photos.filter((_, j) => j !== i))} className="grid h-4 w-4 place-items-center rounded-full bg-slate-300 text-[10px] text-white hover:bg-rose-500">✕</button>
                  </div>
                ))}
              </div>
            )}
          </div>
          <NavButtons onBack={() => setStep(3)} onNext={() => setStep(5)} nextDisabled={!stepValid} />
        </div>
      )}

      {/* STEP 5 — review */}
      {step === 5 && (
        <div className="mt-6 space-y-4">
          <div className="rounded-xl border border-slate-200 p-4 text-sm">
            <div className="font-semibold text-slate-900">{CLAIM_TYPES.find(t => t.id === claimType)?.icon} {CLAIM_TYPES.find(t => t.id === claimType)?.label} claim</div>
            <div className="mt-1 text-slate-600">{policy.vehicle_make_model} · {policy.vehicle_reg_no}</div>
            <div className="text-slate-600">Incident: {fmtDT(incidentDate)} at {garage?.name}</div>
            <div className="mt-2 border-t border-slate-100 pt-2 text-slate-600">"{description}"</div>
            {missingDocs.length > 0 && (
              <div className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800 ring-1 ring-amber-200">
                To follow later: {missingDocs.join(", ")}
              </div>
            )}
          </div>
          <button onClick={submit} disabled={submitting}
            className="w-full rounded-lg bg-emerald-600 px-4 py-3.5 text-base font-bold text-white hover:bg-emerald-700 disabled:opacity-50">
            {submitting ? "Filing…" : "Submit claim"}
          </button>
          <p className="text-center text-[11px] text-slate-400">You'll get an acknowledgement instantly and can track everything live.</p>
        </div>
      )}
    </div>
  );
}

function NavButtons({ onBack, onNext, nextDisabled }) {
  return (
    <div className="flex gap-3 pt-2">
      <button onClick={onBack} className="rounded-lg border border-slate-300 px-5 py-2.5 text-sm font-medium text-slate-600 hover:bg-slate-50">Back</button>
      <button onClick={onNext} disabled={nextDisabled}
        className="flex-1 rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-40">Continue</button>
    </div>
  );
}
