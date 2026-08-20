import type {
  BankEntryId,
  PromptDNAId,
  VehicleId,
} from "../../packages/shared-types/src";
import {
  createPromptDNA,
  mutatePromptDNA,
  validatePromptDNA,
  type DnaAddress,
  type VehicleDNA,
} from "../../packages/prompt-dna/src";
import {
  BankRegistry,
  BankSearchIndex,
  coreBankManifests,
  type BankEntry,
} from "../index";

const APPROVED_VEHICLES = [
  "Mazda RX-7 FD", "Mazda RX-7 FC", "Mazda RX-8",
  "Mitsubishi Lancer Evolution VI", "Mitsubishi Lancer Evolution VIII",
  "Mitsubishi Lancer Evolution IX", "Mitsubishi Eclipse GSX 1995–1999",
  "Nissan 180SX S13 Kouki", "Nissan 240SX S13 Chuki",
  "Nissan Silvia S15", "Nissan Skyline GT-R R32",
  "Nissan Skyline GT-R R34", "Toyota Supra MK4", "Toyota GR Supra",
  "Toyota MR2 SW20", "Toyota AE86 Trueno", "Toyota Chaser JZX100",
  "Toyota Mark II", "Subaru BRZ", "Subaru WRX STI GC8",
  "Subaru WRX STI Blobeye", "Honda S2000 AP1", "Honda NSX NA1",
  "Honda NSX-R", "Honda Integra DC2", "BMW M3 E30", "BMW M3 E36",
  "BMW M3 E46", "BMW M4", "Aston Martin Vantage",
  "Chevrolet Corvette Z06", "Chevrolet Corvette C8 Stingray",
  "Chevrolet Camaro Z28 1969", "Porsche 911 964 Turbo",
  "Porsche 911 992 GT3 RS", "Audi RS6 Avant",
  "Volkswagen Golf GTI MK2", "Ford Mustang Fastback 1969",
  "Dodge Charger R/T 1970", "Dodge Challenger SRT Hellcat", "Ferrari F40",
];

const PHASE_BANKS = new Set([
  "vehicle",
  "wrap",
  "livery",
  "decal",
  "alias",
  "preset",
  "reframing",
]);

describe("Phase 6 vehicle content", () => {
  it("contains the complete approved library plus generic vehicles", async () => {
    const entries = await loadPhaseEntries();
    const baseVehicles = entries.filter(
      (entry) =>
        entry.bank === "vehicle" &&
        entryData(entry).kind === "base-vehicle",
    );
    const names = new Set(baseVehicles.map((entry) => entry.displayName));

    for (const approved of APPROVED_VEHICLES) {
      expect(names.has(approved), approved).toBe(true);
    }
    expect(
      baseVehicles.filter((entry) => entryData(entry).generic === true).length,
    ).toBeGreaterThanOrEqual(8);
  });

  it("searches vehicle aliases and exposes every required modification path", async () => {
    const entries = await loadPhaseEntries();
    const vehicles = entries.filter((entry) => entry.bank === "vehicle");
    const index = new BankSearchIndex(vehicles);

    expect(index.search("fd3s")[0].displayName).toBe("Mazda RX-7 FD");
    const levels = new Set(
      vehicles
        .filter((entry) => entryData(entry).kind === "modification")
        .map((entry) => entryData(entry).level),
    );
    for (const level of [
      "drift-tuned", "track-tuned", "street-tuned", "widebody", "show-car",
      "heavy", "custom-luxury", "futuristic", "concept",
    ]) {
      expect(levels.has(level), level).toBe(true);
    }
  });

  it("provides independent wrap, livery, decal, and placement content", async () => {
    const entries = await loadPhaseEntries();
    expect(entries.filter((entry) => entry.bank === "wrap").length).toBeGreaterThan(30);
    expect(entries.filter((entry) => entry.bank === "livery").length).toBeGreaterThan(20);
    expect(
      entries.filter(
        (entry) => entry.bank === "decal" && entry.category === "types",
      ).length,
    ).toBeGreaterThan(30);
    expect(
      entries.filter(
        (entry) => entry.bank === "decal" && entry.category === "placement",
      ).length,
    ).toBeGreaterThan(12);
  });

  it("changes only the wrap layer while preserving locks and other layers", async () => {
    const dna = createPromptDNA({
      id: "dna-vehicle-content" as PromptDNAId,
      now: NOW,
    });
    const vehicle = vehicleDna();
    dna.vehicles.push(vehicle);
    const lockedTargets: DnaAddress[] = [
      "/baseVehicle",
      "/modification",
      "/wheels",
      "/paint",
      "/livery",
      "/decals",
    ].map((path) => ({
      scope: "vehicle" as const,
      id: vehicle.id,
      path: path as `/${string}`,
    }));
    dna.directives.push(
      ...lockedTargets.map((target, index) => ({
        id: `vehicle-lock-${index}`,
        target,
        lock: "exact" as const,
        change: "preserve" as const,
        randomization: "disabled" as const,
        priority: 100,
        expectedValueHash: null,
        reason: "Preserve layer",
      })),
    );
    const wrapTarget: DnaAddress = {
      scope: "vehicle",
      id: vehicle.id,
      path: "/wrap/description",
    };

    const changed = mutatePromptDNA(
      dna,
      [{ op: "set", target: wrapTarget, value: "holographic wrap" }],
      { allowedTargets: [{ ...wrapTarget, path: "/wrap" }], now: LATER },
    );

    expect(changed.applied).toBe(true);
    expect(changed.dna.vehicles[0].wrap?.description).toBe("holographic wrap");
    expect(changed.dna.vehicles[0].paint).toEqual(vehicle.paint);
    expect(changed.dna.vehicles[0].livery).toEqual(vehicle.livery);
    expect(changed.dna.vehicles[0].decals).toEqual(vehicle.decals);
    expect(validatePromptDNA(changed.dna).issues).toEqual([]);
  });
});

const NOW = "2026-07-30T00:00:00.000Z";
const LATER = "2026-07-30T00:05:00.000Z";

async function loadPhaseEntries(): Promise<BankEntry[]> {
  const manifests = coreBankManifests.filter((manifest) =>
    PHASE_BANKS.has(manifest.bank),
  );
  const registry = new BankRegistry(manifests);
  return (
    await Promise.all(
      manifests.map((manifest) =>
        registry.loadCategory(manifest.bank, manifest.category),
      ),
    )
  ).flatMap((category) => category.entries);
}

function entryData(entry: BankEntry): Record<string, unknown> {
  return (entry as BankEntry & { data: Record<string, unknown> }).data;
}

function vehicleDna(): VehicleDNA {
  return {
    id: "vehicle-content" as VehicleId,
    role: "primary",
    baseVehicle: {
      bankEntryId: "vehicle-mazda" as BankEntryId,
      manufacturer: "Mazda",
      model: "RX-7",
      generation: "FD",
      yearRange: null,
      userCreated: false,
    },
    modification: {
      level: "drift-tuned",
      bodyKitId: null,
      aeroIds: [],
      stance: "low functional drift stance",
      notes: [],
    },
    wheels: { entryId: null, description: "drift wheels", color: "silver" },
    paint: { entryId: null, color: "black", finish: "gloss" },
    wrap: { entryId: null, description: "satin wrap", coverage: "full" },
    livery: {
      entryId: null,
      description: "time attack livery",
      placement: ["doors"],
    },
    decals: [
      {
        id: "decal-content",
        entryId: null,
        description: "door number",
        placement: "driver door",
      },
    ],
    styleSelections: [],
  };
}
