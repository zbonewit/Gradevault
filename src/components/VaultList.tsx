import React, { useRef } from "react";
import { evaluateCard, type CardRecord } from "../grading/evaluateCard";
import { exportVaultJson, importVaultJson } from "../storage/vaultStorage";

interface Props {
  cards: CardRecord[];
  onSelectCard: (card: CardRecord) => void;
  onDeleteCard: (id: string) => void;
  onImportCards: (cards: CardRecord[]) => void;
}

export const VaultList: React.FC<Props> = ({
  cards,
  onSelectCard,
  onDeleteCard,
  onImportCards,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleExport = () => {
    const blob = new Blob([exportVaultJson(cards)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `gradevault-backup-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const imported = importVaultJson(text);
      onImportCards(imported);
    } catch (err) {
      window.alert(
        err instanceof Error ? err.message : "Could not import vault JSON."
      );
    } finally {
      e.target.value = "";
    }
  };

  return (
    <section style={{ display: "grid", gap: 12 }}>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: 8,
          flexWrap: "wrap",
        }}
      >
        <h3 style={{ margin: 0 }}>Saved Vault ({cards.length})</h3>
        <div style={{ display: "flex", gap: 8 }}>
          <button type="button" onClick={handleExport} disabled={!cards.length}>
            Export JSON
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
          >
            Import JSON
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json"
            onChange={handleImportFile}
            style={{ display: "none" }}
          />
        </div>
      </div>

      {!cards.length ? (
        <p style={{ color: "#9ca3af", margin: 0 }}>
          No cards documented yet. Use Assess Card to score and save one.
        </p>
      ) : (
        <div style={{ display: "grid", gap: 8 }}>
          {cards.map((card) => {
            const estimates = evaluateCard(card.assessment);
            const summary = estimates
              .map((est) => `${est.grader}: ${est.projectedLabel}`)
              .join(" • ");

            return (
              <div
                key={card.id}
                style={{
                  border: "1px solid #374151",
                  borderRadius: 8,
                  padding: 12,
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: 12,
                  flexWrap: "wrap",
                }}
              >
                <div>
                  <strong>{card.title}</strong>
                  {card.certNumber ? ` — Cert #${card.certNumber}` : ""}
                  <div style={{ fontSize: 13, color: "#d1d5db" }}>{summary}</div>
                  <div style={{ fontSize: 12, color: "#9ca3af" }}>
                    Updated {new Date(card.updatedAt).toLocaleString()}
                    {card.rawCostBasis !== undefined
                      ? ` • Basis $${card.rawCostBasis.toFixed(2)}`
                      : ""}
                  </div>
                </div>
                <div style={{ display: "flex", gap: 8 }}>
                  <button type="button" onClick={() => onSelectCard(card)}>
                    Edit / Re-Grade
                  </button>
                  <button type="button" onClick={() => onDeleteCard(card.id)}>
                    Delete
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};
