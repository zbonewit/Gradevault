export type CardCategory = "TCG" | "SPORTS" | "NON_SPORTS";
export type Grader = "PSA" | "TAG" | "BGS";
export type DealbreakerFlag =
  | "TRIMMING"
  | "RECOLORING"
  | "RESTORATION"
  | "AUTHENTICITY_DOUBT";

export interface CenteringRatio {
  horizontalMax: number;
  verticalMax: number;
}

export interface DefectLog {
  cornersNotes: string;
  edgesNotes: string;
  surfaceNotes: string;
  defectTags: Array<
    | "CORNER_WHITENING"
    | "CORNER_DING"
    | "EDGE_CHIP"
    | "EDGE_FRAY"
    | "SURFACE_SCRATCH"
    | "PRINT_LINE"
    | "DIMPLE"
    | "CREASE_OR_BEND"
    | "STAIN_OR_MARK"
  >;
  dealbreakers: DealbreakerFlag[];
}

export interface CardAssessmentInput {
  category: CardCategory;
  frontCentering: CenteringRatio;
  backCentering: CenteringRatio;
  scores: {
    centering: number;
    corners: number;
    edges: number;
    surface: number;
  };
  defects: DefectLog;
  photos: {
    frontUrl?: string;
    backUrl?: string;
    macroUrls: string[];
  };
}

export interface GraderEstimate {
  grader: Grader;
  eligible: boolean;
  projectedLabel: string;
  scoreRange?: string;
  bottleneck: "centering" | "corners" | "edges" | "surface" | "eligibility";
  reasons: string[];
}

export interface CardRecord {
  id: string;
  title: string;
  year?: number;
  setName?: string;
  cardNumber?: string;
  certNumber?: string;
  rawCostBasis?: number;
  assessment: CardAssessmentInput;
  compQueryOverride?: string;
  updatedAt: string;
}

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

const worstRatio = (r: CenteringRatio) =>
  Math.max(clamp(r.horizontalMax, 50, 100), clamp(r.verticalMax, 50, 100));

export function evaluateCard(input: CardAssessmentInput): GraderEstimate[] {
  if (input.defects.dealbreakers.length > 0) {
    const reasons = input.defects.dealbreakers.map((d) => `Flagged: ${d}`);
    return (["PSA", "TAG", "BGS"] as const).map((grader) => ({
      grader,
      eligible: false,
      projectedLabel: "Ungradable / Hold",
      bottleneck: "eligibility",
      reasons,
    }));
  }

  const fWorst = worstRatio(input.frontCentering);
  const bWorst = worstRatio(input.backCentering);
  const centering = clamp(input.scores.centering, 1, 10);
  const corners = clamp(input.scores.corners, 1, 10);
  const edges = clamp(input.scores.edges, 1, 10);
  const surface = clamp(input.scores.surface, 1, 10);
  const minSub = Math.min(centering, corners, edges, surface);

  const bottleneck = (
    [
      ["centering", centering],
      ["corners", corners],
      ["edges", edges],
      ["surface", surface],
    ] as const
  ).sort((a, b) => a[1] - b[1])[0][0];

  const psaReasons: string[] = [];
  let psaGrade = 10;
  if (fWorst > 55 || bWorst > 75) {
    psaGrade = Math.min(psaGrade, 9);
    psaReasons.push(
      `Centering ${fWorst}/${100 - fWorst}F, ${bWorst}/${100 - bWorst}B caps PSA 10`
    );
  }
  if (fWorst > 60 || bWorst > 90) psaGrade = Math.min(psaGrade, 8);
  if (fWorst > 65) psaGrade = Math.min(psaGrade, 7);
  psaGrade = Math.min(psaGrade, Math.round(minSub));

  const tagBackCap = input.category === "TCG" ? 65 : 70;
  const tagReasons: string[] = [];
  let tagLabel = "TAG 10 (Gem Mint)";
  let scoreRange = "950–989";
  if (
    fWorst <= 51 &&
    bWorst <= (input.category === "TCG" ? 52 : 54.5) &&
    minSub >= 9.8
  ) {
    tagLabel = "TAG 10 (Pristine)";
    scoreRange = "990–1000";
  } else if (fWorst > 55 || bWorst > tagBackCap || minSub < 9.5) {
    const est = clamp(Math.floor(minSub * 2) / 2, 1, 9.5);
    tagLabel = `TAG ${est}`;
    scoreRange = est >= 9 ? "900–949" : "Below 900";
    tagReasons.push(
      `Checked against ${input.category} back limit (${tagBackCap}/${100 - tagBackCap})`
    );
  }

  const bgsGrade = clamp(Math.floor(minSub * 2) / 2, 1, 9.5);
  let bgsLabel = `BGS ${bgsGrade}`;
  const bgsReasons: string[] = [];
  if (fWorst === 50 && bWorst <= 55 && minSub === 10) {
    bgsLabel = "BGS 10 (Black Label target)";
  } else if (fWorst <= 55 && bWorst <= 60 && minSub >= 9.5) {
    bgsLabel = "BGS 9.5 (Gold target)";
  } else {
    bgsReasons.push(`Lowest subgrade (${minSub}) limits BGS ceiling`);
  }

  return [
    {
      grader: "PSA",
      eligible: true,
      projectedLabel: `PSA ${psaGrade}`,
      bottleneck,
      reasons: psaReasons,
    },
    {
      grader: "TAG",
      eligible: true,
      projectedLabel: tagLabel,
      scoreRange,
      bottleneck,
      reasons: tagReasons,
    },
    {
      grader: "BGS",
      eligible: true,
      projectedLabel: bgsLabel,
      bottleneck,
      reasons: bgsReasons,
    },
  ];
}
