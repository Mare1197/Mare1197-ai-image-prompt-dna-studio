import type {
  BankEntryId,
  CreatureId,
  HumanId,
  IsoDateTime,
  JsonValue,
  NamedPresetSize,
  ProjectId,
  PromptDNAId,
  PromptVersionId,
  ReferenceId,
  ReferenceRole,
  ValidationIssue,
  VehicleId,
} from "../../shared-types/src";

export const PROMPT_DNA_SCHEMA_VERSION = 1 as const;

export type DnaFieldPath = `/${string}`;
export type NamespacedKey = `${string}:${string}`;
export type SubjectRole = "primary" | "secondary" | "background";

export interface GoalPriority {
  id: string;
  label: string;
  priority: number;
}

export interface GoalDNA {
  title: string;
  intent: string;
  audience: string | null;
  usage: string | null;
  priorities: GoalPriority[];
}

export interface WeightedBankSelection {
  entryId: BankEntryId;
  strength: number;
  priority: number;
}

export interface HumanIdentityDNA {
  profileId: BankEntryId | null;
  name: string | null;
  description: string | null;
}

export interface HumanAppearanceDNA {
  agePresentation: string | null;
  hair: string | null;
  features: string[];
}

export interface GarmentSelection {
  entryId: BankEntryId;
  layer: "base" | "top" | "bottom" | "outerwear" | "accessory";
  editorialAdultOnly: boolean;
  notes: string[];
}

export interface WardrobeDNA {
  outfitId: BankEntryId | null;
  garments: GarmentSelection[];
  stylingNotes: string[];
}

export interface FootwearDNA {
  entryId: BankEntryId;
  silhouette: "heel" | "low-profile-sneaker" | "flat" | "other-allowed";
  soleProfile: "thin" | "standard-low";
  color: string | null;
  materialId: BankEntryId | null;
}

export interface PoseDNA {
  entryId: BankEntryId | null;
  description: string | null;
  action: string | null;
}

export interface HumanSubjectDNA {
  id: HumanId;
  kind: "human";
  role: SubjectRole;
  identity: HumanIdentityDNA;
  adultStatus: "adult-confirmed" | "minor" | "unknown";
  appearance: HumanAppearanceDNA;
  wardrobe: WardrobeDNA;
  footwear: FootwearDNA | null;
  pose: PoseDNA | null;
  styleSelections: WeightedBankSelection[];
}

export interface CreatureIdentityDNA {
  profileId: BankEntryId | null;
  name: string | null;
  creatureType: string;
  description: string | null;
}

export interface CreatureAnatomyDNA {
  bodyPlan: string | null;
  traits: string[];
}

export interface CreatureScaleDNA {
  label: "tiny" | "human-scale" | "large" | "giant" | "colossal";
  relativeTo: string | null;
}

export interface CreatureSurfaceDNA {
  materialIds: BankEntryId[];
  description: string | null;
}

export interface CreatureSubjectDNA {
  id: CreatureId;
  kind: "creature";
  role: SubjectRole;
  identity: CreatureIdentityDNA;
  anatomy: CreatureAnatomyDNA;
  scale: CreatureScaleDNA | null;
  surface: CreatureSurfaceDNA | null;
  pose: PoseDNA | null;
  styleSelections: WeightedBankSelection[];
}

export interface VehicleIdentityDNA {
  bankEntryId: BankEntryId | null;
  manufacturer: string;
  model: string;
  generation: string | null;
  yearRange: string | null;
  userCreated: boolean;
}

export interface VehicleModificationDNA {
  level:
    | "stock"
    | "street-tuned"
    | "drift-tuned"
    | "track-tuned"
    | "widebody"
    | "show-car"
    | "heavily-modified"
    | "custom-luxury"
    | "futuristic";
  bodyKitId: BankEntryId | null;
  aeroIds: BankEntryId[];
  stance: string | null;
  notes: string[];
}

export interface WheelDNA {
  entryId: BankEntryId | null;
  description: string | null;
  color: string | null;
}

export interface PaintDNA {
  entryId: BankEntryId | null;
  color: string | null;
  finish: string | null;
}

export interface WrapDNA {
  entryId: BankEntryId | null;
  description: string | null;
  coverage: "full" | "partial" | "accent";
}

export interface LiveryDNA {
  entryId: BankEntryId | null;
  description: string | null;
  placement: string[];
}

export interface DecalDNA {
  id: string;
  entryId: BankEntryId | null;
  description: string | null;
  placement: string;
}

export interface VehicleDNA {
  id: VehicleId;
  role: SubjectRole;
  baseVehicle: VehicleIdentityDNA;
  modification: VehicleModificationDNA;
  wheels: WheelDNA | null;
  paint: PaintDNA | null;
  wrap: WrapDNA | null;
  livery: LiveryDNA | null;
  decals: DecalDNA[];
  styleSelections: WeightedBankSelection[];
}

export interface DescribedBankDNA {
  entryId: BankEntryId | null;
  description: string | null;
  details: string[];
}

export interface CameraDNA extends DescribedBankDNA {
  lens: string | null;
  angle: string | null;
}

export interface CompositionDNA extends DescribedBankDNA {
  framing: string | null;
}

export interface LightingDNA extends DescribedBankDNA {
  direction: string | null;
  contrast: string | null;
}

export interface PaletteDNA extends DescribedBankDNA {
  colors: string[];
}

export interface PromptDNAReference {
  referenceId: ReferenceId;
  roles: ReferenceRole[];
  priority: number;
  weight: number;
  crop: NormalizedRect | null;
  focusRegions: NormalizedRect[];
  state: "include" | "ignore";
  locked: boolean;
  notes: string;
  populatedTargets: DnaAddress[];
}

export interface NormalizedRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface PositiveReframeRecord {
  id: string;
  sourceRuleId: string;
  originalRestriction: string;
  positiveInstruction: string;
  status: "proposed" | "accepted" | "rejected";
}

export type DnaAddress =
  | { scope: "document"; path: DnaFieldPath }
  | { scope: "human"; id: HumanId; path: DnaFieldPath }
  | { scope: "creature"; id: CreatureId; path: DnaFieldPath }
  | { scope: "vehicle"; id: VehicleId; path: DnaFieldPath };

export interface DnaDirective {
  id: string;
  target: DnaAddress;
  lock: "none" | "approximate" | "exact";
  change: "preserve" | "flexible" | "regenerate";
  randomization: "disabled" | "allowed" | "required";
  priority: number;
  expectedValueHash: string | null;
  reason: string | null;
}

export interface ExclusionRule {
  id: string;
  target: DnaAddress | null;
  kind: "bank-entry" | "category" | "term" | "property";
  value: string;
  source: "user" | "policy" | "compatibility";
  hard: boolean;
}

export interface ChangeRequest {
  id: string;
  scope: DnaAddress[];
  instruction: string;
  mode: "change-only" | "prefer" | "explore";
  status: "pending" | "applied" | "rejected";
  createdAt: IsoDateTime;
}

export interface VariationLineage {
  parentDnaId: PromptDNAId;
  parentVersionId: PromptVersionId | null;
  branchName: string;
  variationNumber: number;
  changed: DnaAddress[];
  preserved: DnaAddress[];
  locked: DnaAddress[];
}

export type PromptDNAAdapterId =
  | "universal"
  | "chatgpt-images"
  | "nano-banana-pro";

export interface ModelAdapterSelection {
  adapterId: PromptDNAAdapterId;
  modelId: string | null;
}

export interface OutputSettings {
  presetSize: NamedPresetSize;
  outputCount: number;
  promptMode: "concise" | "detailed";
}

export interface PromptDNA {
  schemaVersion: typeof PROMPT_DNA_SCHEMA_VERSION;
  id: PromptDNAId;
  projectId: ProjectId | null;
  goal: GoalDNA;
  originalPrompt: string;
  activeVersionId: PromptVersionId | null;
  humans: HumanSubjectDNA[];
  creatures: CreatureSubjectDNA[];
  vehicles: VehicleDNA[];
  environment: DescribedBankDNA | null;
  camera: CameraDNA | null;
  composition: CompositionDNA | null;
  lighting: LightingDNA | null;
  palette: PaletteDNA | null;
  mood: DescribedBankDNA | null;
  styles: WeightedBankSelection[];
  effects: WeightedBankSelection[];
  materials: WeightedBankSelection[];
  references: PromptDNAReference[];
  positiveReframing: PositiveReframeRecord[];
  directives: DnaDirective[];
  requestedChanges: ChangeRequest[];
  exclusions: ExclusionRule[];
  variation: VariationLineage | null;
  modelAdapter: ModelAdapterSelection | null;
  outputSettings: OutputSettings;
  extensions: Record<NamespacedKey, JsonValue>;
  createdAt: IsoDateTime;
  updatedAt: IsoDateTime;
}

export type DnaValidationIssue = ValidationIssue<DnaAddress | string>;

export interface DnaChange {
  target: DnaAddress;
  before: JsonValue | undefined;
  after: JsonValue | undefined;
}

export type DnaPatchOperation =
  | { op: "set"; target: DnaAddress; value: JsonValue }
  | { op: "remove"; target: DnaAddress };

export interface MutationResult {
  applied: boolean;
  dna: PromptDNA;
  changes: DnaChange[];
  issues: DnaValidationIssue[];
}

export interface PromptDNADiffEntry {
  path: string;
  before: JsonValue | undefined;
  after: JsonValue | undefined;
  kind: "added" | "removed" | "changed";
}
