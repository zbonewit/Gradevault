import React, { useMemo, useState } from "react";
import {
  evaluateCard,
  type CardAssessmentInput,
  type CardCategory,
  type CardRecord,
  type DealbreakerFlag,
  type DefectLog,
} from "../grading/evaluateCard";

type DefectTag = DefectLog["defectTags"][number];

const DEFECT_TAGS: DefectTag[] = [
  "CORNER_WHITENING",
  "CORNER_DING",
  "EDGE_CHIP",
  "EDGE_FRAY",
  "SURFACE_SCRATCH",
  "PRINT_LINE",
  "DIMPLE",
  "CREASE_OR_BEND",
  "STAIN_OR_MARK",
];

const DEALBREAKERS: DealbreakerFlag[] = [
  "TRIMMING",
  "RECOLORING",
  "RESTORATION",
  "AUTHENTICITY_DOUBT",
];

interface Props {
  open: boolean;
  initialCard?: Partial<CardRecord> | null;
  onClose: () => void;
  onSave: (card: CardRecord) => void;
  onRunComps?: (query: string) => void;
}

function buildDefaultAssessment(): CardAssessmentInput {
  return {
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
    photos: { macroUrls: [] },
  };
}

export const GradingAssessmentDrawer: React.FC<Props> = ({
  open,
  initialCard,
  onClose,
  onSave,
  onRunComps,
}) => {
  const [title, setTitle] = useState(initialCard?.title ?? "");
  const [certNumber, setCertNumber] = useState(initialCard?.certNumber ?? "");
  const [rawCostBasis, setRawCostBasis] = useState(
    initialCard?.rawCostBasis !== undefined ? String(initialCard.rawCostBasis) : ""
  );
  const [assessment, setAssessment] = useState<CardAssessmentInput>(
    () => initialCard?.assessment ?? buildDefaultAssessment()
  );

  const estimates = useMemo(() => evaluateCard(assessment), [assessment]);

  if (!open) return null;

  const toggleTag = (tag: DefectTag) => {
    setAssessment((prev) => {
      const exists = prev.defects.defectTags.includes(tag);
      return {
        ...prev,
        defects: {
          ...prev.defects,
          defectTags: exists
            ? prev.defects.defectTags.filter((t) => t !== tag)
            : [...prev.defects.defectTags, tag],
        },
      };
    });
  };

  const toggleDealbreaker = (flag: DealbreakerFlag) => {
    setAssessment((prev) => {
      const exists = prev.defects.dealbreakers.includes(flag);
      return {
        ...prev,
        defects: {
          ...prev.defects,
          dealbreakers: exists
            ? prev.defects.dealbreakers.filter((f) => f !== flag)
            : [...prev.defects.dealbreakers, flag],
        },
      };
    });
  };

  const handleSave = () => {
    const cleanTitle = title.trim() || "Untitled Card";
    const parsedCost = rawCostBasis.trim() ? Number(rawCostBasis) : undefined;
    const record: CardRecord = {
      id: initialCard?.id ?? crypto.randomUUID(),
      title: cleanTitle,
      year: initialCard?.year,
      setName: initialCard?.setName,
      cardNumber: initialCard?.cardNumber,
      certNumber: certNumber.trim() || undefined,
      rawCostBasis: Number.isFinite(parsedCost) ? parsedCost : undefined,
      assessment,
      compQueryOverride: initialCard?.compQueryOverride,
      updatedAt: new Date().toISOString(),
    };
    onSave(record);
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(0, 0, 0, 0.55)",
        display: "flex",
        justifyContent: "flex-end",
        zIndex: 50,
      }}
    >
      <div
        style={{
          width: "min(560px, 100vw)",
          height: "100%",
          background: "#111318",
          color: "#f3f4f6",
          padding: 20,
          overflowY: "auto",
          display: "flex",
          flexDirection: "column",
          gap: 16,
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <h2 style={{ margin: 0, fontSize: 18 }}>Grading Assessment</h2>
          <button type="button" onClick={onClose}>Close</button>
        </div>

        <label style={{ display: "grid", gap: 4 }}>
          <span>Card Title</span>
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Base Set Charizard" />
        </label>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8 }}>
          <label style={{ display: "grid", gap: 4 }}>
            <span>Category</span>
            <select
              value={assessment.category}
              onChange={(e) =>
                setAssessment((p) => ({ ...p, category: e.target.value as CardCategory }))
              }
            >
              <option value="TCG">TCG</option>
              <option value="SPORTS">SPORTS</option>
              <option value="NON_SPORTS">NON_SPORTS</option>
            </select>
          </label>
          <label style={{ display: "grid", gap: 4 }}>
            <span>Cost Basis ($)</span>
            <input
              type="number"
              min={0}
              step="0.01"
              value={rawCostBasis}
              onChange={(e) => setRawCostBasis(e.target.value)}
            />
          </label>
          <label style={{ display: "grid", gap: 4 }}>
            <span>Cert # (optional)</span>
            <input value={certNumber} onChange={(e) => setCertNumber(e.target.value)} />
          </label>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
          <label style={{ display: "grid", gap: 4 }}>
            <span>Front Centering Max (50–100)</span>
            <input
              type="number"
              min={50}
              max={100}
              value={assessment.frontCentering.horizontalMax}
              onChange={(e) =>
                setAssessment((p) => ({
                  ...p,
                  frontCentering: {
                    horizontalMax: Number(e.target.value),
                    verticalMax: Number(e.target.value),
                  },
                }))
              }
            />
          </label>
          <label style={{ display: "grid", gap: 4 }}>
            <span>Back Centering Max (50–100)</span>
            <input
              type="number"
              min={50}
              max={100}
              value={assessment.backCentering.horizontalMax}
              onChange={(e) =>
                setAssessment((p) => ({
                  ...p,
                  backCentering: {
                    horizontalMax: Number(e.target.value),
                    verticalMax: Number(e.target.value),
                  },
                }))
              }
            />
          </label>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 8 }}>
          {(["centering", "corners", "edges", "surface"] as const).map((key) => (
            <label key={key} style={{ display: "grid", gap: 4 }}>
              <span style={{ textTransform: "capitalize" }}>{key}</span>
              <input
                type="number"
                min={1}
                max={10}
                step={0.5}
                value={assessment.scores[key]}
                onChange={(e) =>
                  setAssessment((p) => ({
                    ...p,
                    scores: { ...p.scores, [key]: Number(e.target.value) },
                  }))
                }
              />
            </label>
          ))}
        </div>

        <div>
          <div style={{ fontSize: 13, marginBottom: 6 }}>Defect Tags</div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
            {DEFECT_TAGS.map((tag) => {
              const active = assessment.defects.defectTags.includes(tag);
              return (
                <button
                  key={tag}
                  type="button"
                  onClick={() => toggleTag(tag)}
                  style={{ opacity: active ? 1 : 0.65, fontWeight: active ? 700 : 400 }}
                >
                  {tag}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <div style={{ fontSize: 13, marginBottom: 6 }}>Dealbreakers</div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
            {DEALBREAKERS.map((flag) => {
              const active = assessment.defects.dealbreakers.includes(flag);
              return (
                <button
                  key={flag}
                  type="button"
                  onClick={() => toggleDealbreaker(flag)}
                  style={{ opacity: active ? 1 : 0.65, fontWeight: active ? 700 : 400 }}
                >
                  {flag}
                </button>
              );
            })}
          </div>
        </div>

        <div style={{ display: "grid", gap: 8 }}>
          <div style={{ fontSize: 13, fontWeight: 600 }}>Projected Grades</div>
          {estimates.map((est) => (
            <div
              key={est.grader}
              style={{
                border: "1px solid #374151",
                borderRadius: 8,
                padding: 10,
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: 8,
              }}
            >
              <div>
                <strong>{est.grader}:</strong> {est.projectedLabel}
                {est.scoreRange ? ` (${est.scoreRange})` : ""}
                <div style={{ fontSize: 12, color: "#9ca3af" }}>
                  Bottleneck: {est.bottleneck}
                  {est.reasons.length ? ` • ${est.reasons.join("; ")}` : ""}
                </div>
              </div>
              {onRunComps && est.eligible && (
                <button
                  type="button"
                  onClick={() =>
                    onRunComps(`${title.trim() || "Card"} ${est.projectedLabel}`)
                  }
                >
                  Comps
                </button>
              )}
            </div>
          ))}
        </div>

        <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: "auto" }}>
          <button type="button" onClick={onClose}>Cancel</button>
          <button type="button" onClick={handleSave}>Save to Vault</button>
        </div>
      </div>
    </div>
  );
};
