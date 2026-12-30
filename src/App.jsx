import { useState } from "react";
import { GradingAssessmentDrawer } from "./components/GradingAssessmentDrawer";
import { VaultList } from "./components/VaultList";
import {
  deleteVaultCard,
  loadVaultCards,
  upsertVaultCard,
} from "./storage/vaultStorage";

const PROXY_URL = "https://compsniper-proxy.zac-cards.workers.dev";

function formatMoney(value) {
  if (typeof value !== "number" || Number.isNaN(value)) return "—";
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
  }).format(value);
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
        style={{ display: "flex", gap: 8, justifyContent: "center", flexWrap: "wrap", marginBottom: 24 }}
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
          onClick={handleOpenNewCard}
          style={{ padding: "10px 16px", fontSize: 16, cursor: "pointer" }}
        >
          Assess Raw Card
        </button>
      </form>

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
