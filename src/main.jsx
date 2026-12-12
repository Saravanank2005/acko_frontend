import React, { useState } from "react";
import { createRoot } from "react-dom/client";
import { api, inr, fmtDT } from "./api.js";
import { FileClaimPage } from "./components.jsx";
import { MyClaimsPage, ClaimDetailPage } from "./pages.jsx";
import "./index.css";

function App() {
  const [route, setRoute] = useState(window.location.hash || "#/file");
  const [claimId, setClaimId] = useState(null);

  window.addEventListener("hashchange", () => setRoute(window.location.hash));

  const go = (hash) => { window.location.hash = hash; setRoute(hash); };
  const openClaim = (id) => { setClaimId(id); go(`#/claim/${id}`); };
  const goClaim = (id) => { setClaimId(id); go(`#/claim/${id}`); };

  let page;
  if (route.startsWith("#/claim/")) {
    page = <ClaimDetailPage claimId={claimId || route.split("/")[2]} />;
  } else if (route === "#/claims") {
    page = <MyClaimsPage openClaim={openClaim} goFile={() => go("#/file")} />;
  } else {
    page = <FileClaimPage goClaim={goClaim} />;
  }

  return (
    <div className="min-h-screen bg-slate-100 pb-20 text-slate-900">
      <header className="sticky top-0 z-10 border-b border-white/60 bg-white/70 shadow-[0_1px_0_rgb(15_23_42/0.04)] backdrop-blur-xl">
        <div className="mx-auto flex max-w-2xl items-center justify-between px-4 py-3">
          <button onClick={() => go("#/file")} className="group flex items-center gap-2.5 font-extrabold tracking-tight text-slate-900">
            <span className="grid h-8 w-8 place-items-center rounded-xl bg-gradient-to-br from-indigo-600 via-indigo-500 to-violet-500 text-sm text-white shadow-lg shadow-indigo-500/30 transition-transform group-hover:scale-105">CD</span>
            <span className="text-lg">ClaimDesk</span>
          </button>
          <nav className="flex gap-1 rounded-xl bg-slate-100/80 p-1 text-sm font-semibold">
            <button onClick={() => go("#/file")} className={`rounded-lg px-3.5 py-1.5 transition-all ${route === "#/file" ? "bg-white text-indigo-700 shadow-sm" : "text-slate-500 hover:text-slate-800"}`}>File</button>
            <button onClick={() => go("#/claims")} className={`rounded-lg px-3.5 py-1.5 transition-all ${route.startsWith("#/claim") || route === "#/claims" ? "bg-white text-indigo-700 shadow-sm" : "text-slate-500 hover:text-slate-800"}`}>My claims</button>
          </nav>
        </div>
      </header>
      {page}
      <footer className="fixed inset-x-0 bottom-0 border-t border-slate-200 bg-white/95 backdrop-blur sm:hidden">
        <div className="flex">
          <button onClick={() => go("#/file")} className={`flex-1 py-3 text-center text-xs font-semibold ${route === "#/file" ? "text-indigo-600" : "text-slate-400"}`}>File a claim</button>
          <button onClick={() => go("#/claims")} className={`flex-1 py-3 text-center text-xs font-semibold ${route !== "#/file" ? "text-indigo-600" : "text-slate-400"}`}>My claims</button>
        </div>
      </footer>
    </div>
  );
}

createRoot(document.getElementById("root")).render(<App />);
