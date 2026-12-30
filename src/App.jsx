import { useState } from "react";
import { GradingAssessmentDrawer } from "./components/GradingAssessmentDrawer";
import { VaultList } from "./components/VaultList";
import { assessScanLocal } from "./grading/assessScanLocal";
import {
  deleteVaultCard,
  loadVaultCards,
  upsertVaultCard,
} from "./storage/vaultStorage";

const PROXY_URL = "https://compsniper-proxy.zac-cards.workers.dev";
const VISION_ENDPOINT_KEY = "gradevault.visionEndpoint";
const VISION_MODEL_KEY = "gradevault.visionModel";

const VALID_DEFECT_TAGS = new Set([
  "CORNER_WHITENING",
  "CORNER_DING",
  "EDGE_CHIP",
  "EDGE_FRAY",
  "SURFACE_SCRATCH",
  "PRINT_LINE",
  "DIMPLE",
  "CREASE_OR_BEND",
  "STAIN_OR_MARK",
]);

const VALID_DEALBREAKERS = new Set([
  "TRIMMING",
  "RECOLORING",
  "RESTORATION",
  "AUTHENTICITY_DOUBT",
]);

function formatMoney(value) {
  if (typeof value !== "number" || Number.isNaN(value)) return "—";
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
  }).format(value);
}

function loadVisionPref(key, fallback) {
  try {
    return localStorage.getItem(key) || fallback;
  } catch {
    return fallback;
  }
}

export default function App() {
  const [query, setQuery] = useState("Charizard PSA 10");
  const [ebaySite, setEbaySite] = useState("EBAY_US");
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const [vaultCards, setVaultCards] = useState(() => loadVaultCards());
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [activeCard, setActiveCard] = useState(null);

  const [scanPanelOpen, setScanPanelOpen] = useState(false);
  const [visionEndpoint, setVisionEndpoint] = useState(() =>
    loadVisionPref(VISION_ENDPOINT_KEY, "http://127.0.0.1:8080/v1/chat/completions")
  );
  const [visionModel, setVisionModel] = useState(() =>
    loadVisionPref(VISION_MODEL_KEY, "local-vlm")
  );
  const [frontFile, setFrontFile] = useState(null);
  const [backFile, setBackFile] = useState(null);
  const [scanning, setScanning] = useState(false);
  const [scanError, setScanError] = useState("");
  const [scanNotice, setScanNotice] = useState("");

  async function runSearch(searchQuery) {
    const trimmed = (searchQuery ?? query).trim();
    if (!trimmed) return;

    setLoading(true);
    setError("");

    try {
      const url = new URL(PROXY_URL);
      url.searchParams.set("q", trimmed);
      url.searchParams.set("ebaySite", ebaySite.trim() || "EBAY_US");

      const res = await fetch(url.toString());
      const json = await res.json();

      if (!res.ok) {
        throw new Error(json?.error || `Request failed (${res.status})`);
      }

      setData(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to fetch");
    } finally {
      setLoading(false);
    }
  }

  async function handleSearch(e) {
    e.preventDefault();
    await runSearch(query);
  }

  function handleOpenNewCard() {
    setActiveCard(null);
    setDrawerOpen(true);
  }

  function handleOpenFromListing(item) {
    setActiveCard({
      title: item.title || "Untitled Card",
      assessment: {
        category: "TCG",
        frontCentering: { horizontalMax: 55, verticalMax: 55 },
        backCentering: { horizontalMax: 60, verticalMax: 60 },
        scores: { centering: 10, corners: 10, edges: 10, surface: 10 },
        defects: {
          cornersNotes: "",
          edgesNotes: "",
          surfaceNotes: "",
          defectTags: [],
          dealbreakers: [],
        },
        photos: {
          frontUrl: item.thumbnailUrl || undefined,
          macroUrls: [],
        },
      },
    });
    setDrawerOpen(true);
  }

  function saveVisionPrefs(nextEndpoint, nextModel) {
    try {
      localStorage.setItem(VISION_ENDPOINT_KEY, nextEndpoint);
      localStorage.setItem(VISION_MODEL_KEY, nextModel);
    } catch {
      // Ignore storage quota/privacy errors
    }
  }

  async function handleRunScan(e) {
    e.preventDefault();
    if (!frontFile) {
      setScanError("Choose at least a front card scan.");
      return;
    }

    const endpoint = visionEndpoint.trim();
    const model = visionModel.trim() || "local-vlm";
    saveVisionPrefs(endpoint, model);

    setScanning(true);
    setScanError("");
    setScanNotice("");

    try {
      const draft = await assessScanLocal({
        endpointUrl: endpoint,
        model,
        frontFile,
        backFile,
      });

      const defects = draft.defects || {
        cornersNotes: "",
        edgesNotes: "",
        surfaceNotes: "",
        defectTags: [],
        dealbreakers: [],
      };

      const filteredTags = (defects.defectTags || []).filter((t) =>
        VALID_DEFECT_TAGS.has(t)
      );
      const filteredDealbreakers = (defects.dealbreakers || []).filter((d) =>
        VALID_DEALBREAKERS.has(d)
      );

      setScanNotice(
        draft.confidenceNotes
          ? `AI scan draft loaded: ${draft.confidenceNotes}`
          : "AI scan draft loaded — review centering and defects before saving."
      );

      setActiveCard({
        title: draft.title || frontFile.name.replace(/\.[^.]+$/, ""),
        assessment: {
          category: draft.category || "TCG",
          frontCentering: draft.frontCentering || { horizontalMax: 55, verticalMax: 55 },
          backCentering: draft.backCentering || { horizontalMax: 60, verticalMax: 60 },
          scores: draft.scores || { centering: 8.5, corners: 8.5, edges: 8.5, surface: 8.5 },
          defects: {
            cornersNotes: defects.cornersNotes || "",
            edgesNotes: defects.edgesNotes || "",
            surfaceNotes: defects.surfaceNotes || "",
            defectTags: filteredTags,
            dealbreakers: filteredDealbreakers,
          },
          photos: { macroUrls: [] },
        },
      });
      setScanPanelOpen(false);
      setDrawerOpen(true);
    } catch (err) {
      setScanError(
        err instanceof Error
          ? `${err.message} (check llama-server CORS, port, and image size)`
          : "Failed to scan card"
      );
    } finally {
      setScanning(false);
    }
  }

  function handleSaveCard(card) {
    const next = upsertVaultCard(card);
    setVaultCards(next);
  }

  function handleDeleteCard(id) {
    const next = deleteVaultCard(id);
    setVaultCards(next);
  }

  function handleImportCards(cards) {
    setVaultCards(cards);
  }

  function handleRunCompsFromDrawer(nextQuery) {
    setQuery(nextQuery);
    setDrawerOpen(false);
    runSearch(nextQuery);
  }

  const items = Array.isArray(data?.items) ? data.items : [];

  return (
    <main style={{ maxWidth: 1040, margin: "0 auto", padding: "32px 20px", fontFamily: "system-ui, sans-serif" }}>
      <h1 style={{ textAlign: "center", marginBottom: 20 }}>GradeVault</h1>

      <form
        onSubmit={handleSearch}
        style={{ display: "flex", gap: 8, justifyContent: "center", flexWrap: "wrap", marginBottom: 16 }}
      >
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Card search (e.g. Charizard PSA 10)"
          style={{ padding: "10px 12px", minWidth: 260, fontSize: 16 }}
        />
        <input
          value={ebaySite}
          onChange={(e) => setEbaySite(e.target.value)}
          placeholder="EBAY_US"
          style={{ padding: "10px 12px", width: 140, fontSize: 16 }}
        />
        <button type="submit" disabled={loading} style={{ padding: "10px 18px", fontSize: 16, cursor: "pointer" }}>
          {loading ? "Searching..." : "Search"}
        </button>
        <button
          type="button"
          onClick={() => {
            setScanError("");
            setScanPanelOpen((prev) => !prev);
          }}
          style={{ padding: "10px 16px", fontSize: 16, cursor: "pointer" }}
        >
          {scanPanelOpen ? "Close Scan AI" : "Scan Card (AI)"}
        </button>
        <button
          type="button"
          onClick={handleOpenNewCard}
          style={{ padding: "10px 16px", fontSize: 16, cursor: "pointer" }}
        >
          Assess Raw Card
        </button>
      </form>

      {scanNotice && (
        <p style={{ color: "#1d4ed8", textAlign: "center", fontSize: 14, marginBottom: 16 }}>
          {scanNotice}
        </p>
      )}

      {scanPanelOpen && (
        <form
          onSubmit={handleRunScan}
          style={{
            border: "1px solid #d1d5db",
            borderRadius: 12,
            padding: 16,
            marginBottom: 24,
            background: "#f9fafb",
            color: "#111827",
            display: "grid",
            gap: 12,
          }}
        >
          <div style={{ fontWeight: 700, fontSize: 15 }}>
            Local Vision Scan (AI estimate — verify before grading)
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 10 }}>
            <label style={{ display: "grid", gap: 4, fontSize: 13 }}>
              Vision Endpoint
              <input
                value={visionEndpoint}
                onChange={(e) => setVisionEndpoint(e.target.value)}
                placeholder="http://127.0.0.1:8080/v1/chat/completions"
                style={{ padding: 8, fontSize: 14 }}
              />
            </label>
            <label style={{ display: "grid", gap: 4, fontSize: 13 }}>
              Model Name
              <input
                value={visionModel}
                onChange={(e) => setVisionModel(e.target.value)}
                placeholder="local-vlm"
                style={{ padding: 8, fontSize: 14 }}
              />
            </label>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 10 }}>
            <label style={{ display: "grid", gap: 4, fontSize: 13 }}>
              Front Scan (required)
              <input
                type="file"
                accept="image/*"
                onChange={(e) => setFrontFile(e.target.files?.[0] || null)}
              />
            </label>
            <label style={{ display: "grid", gap: 4, fontSize: 13 }}>
              Back Scan (optional)
              <input
                type="file"
                accept="image/*"
                onChange={(e) => setBackFile(e.target.files?.[0] || null)}
              />
            </label>
          </div>
          {scanError && (
            <p style={{ color: "#b91c1c", margin: 0, fontSize: 14, fontWeight: 600 }}>
              {scanError}
            </p>
          )}
          <div style={{ display: "flex", gap: 8 }}>
            <button type="submit" disabled={scanning} style={{ padding: "8px 16px", cursor: "pointer" }}>
              {scanning ? "Analyzing Scan..." : "Analyze & Open Drawer"}
            </button>
          </div>
        </form>
      )}

      {error && (
        <p style={{ color: "#b91c1c", textAlign: "center", fontWeight: 600 }}>{error}</p>
      )}

      {data && (
        <>
          <section
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))",
              gap: 12,
              marginBottom: 24,
            }}
          >
            <div style={{ border: "1px solid #e5e7eb", borderRadius: 10, padding: 14 }}>
              <div style={{ fontSize: 12, color: "#6b7280" }}>Median Comp</div>
              <div style={{ fontSize: 22, fontWeight: 700 }}>{formatMoney(data.rawMedian)}</div>
            </div>
            <div style={{ border: "1px solid #e5e7eb", borderRadius: 10, padding: 14 }}>
              <div style={{ fontSize: 12, color: "#6b7280" }}>Total Results</div>
              <div style={{ fontSize: 22, fontWeight: 700 }}>{data.totalResults ?? "—"}</div>
            </div>
            <div style={{ border: "1px solid #e5e7eb", borderRadius: 10, padding: 14 }}>
              <div style={{ fontSize: 12, color: "#6b7280" }}>Sample Size</div>
              <div style={{ fontSize: 22, fontWeight: 700 }}>{data.rawSampleCount ?? items.length}</div>
            </div>
            <div style={{ border: "1px solid #e5e7eb", borderRadius: 10, padding: 14 }}>
              <div style={{ fontSize: 12, color: "#6b7280" }}>Match Quality</div>
              <div style={{ fontSize: 22, fontWeight: 700 }}>{data.matchQuality ?? "—"}</div>
            </div>
          </section>

          <section
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))",
              gap: 16,
              marginBottom: 32,
            }}
          >
            {items.map((item) => (
              <article
                key={item.itemId || item.url}
                style={{
                  border: "1px solid #e5e7eb",
                  borderRadius: 12,
                  overflow: "hidden",
                  display: "flex",
                  flexDirection: "column",
                  background: "#fff",
                  color: "#111827",
                }}
              >
                {item.thumbnailUrl && (
                  <img
                    src={item.thumbnailUrl}
                    alt={item.title || "Card listing"}
                    style={{ width: "100%", height: 180, objectFit: "cover", background: "#f3f4f6" }}
                  />
                )}
                <div style={{ padding: 12, display: "flex", flexDirection: "column", gap: 8, flex: 1 }}>
                  <div style={{ fontSize: 14, fontWeight: 600, lineHeight: 1.35 }}>
                    {item.title}
                  </div>
                  <div style={{ fontSize: 12, color: "#6b7280" }}>
                    {item.condition || "Condition unknown"}
                  </div>
                  <div style={{ display: "flex", gap: 8, marginTop: "auto", flexWrap: "wrap" }}>
                    <button type="button" onClick={() => handleOpenFromListing(item)}>
                      Assess Card
                    </button>
                    {item.url && (
                      <a href={item.url} target="_blank" rel="noreferrer">
                        Listing
                      </a>
                    )}
                  </div>
                </div>
              </article>
            ))}
          </section>
        </>
      )}

      <VaultList
        cards={vaultCards}
        onSelectCard={(card) => {
          setActiveCard(card);
          setDrawerOpen(true);
        }}
        onDeleteCard={handleDeleteCard}
        onImportCards={handleImportCards}
      />

      <GradingAssessmentDrawer
        key={activeCard?.id || activeCard?.title || (drawerOpen ? "new-card" : "closed")}
        open={drawerOpen}
        initialCard={activeCard}
        onClose={() => setDrawerOpen(false)}
        onSave={handleSaveCard}
        onRunComps={handleRunCompsFromDrawer}
      />
    </main>
  );
}
