import { bankId } from "../factories";
import { fixtureBase } from "../fixture-base";

const presets = [
  ["Drift Build", "drift-tuned"],
  ["Track Build", "track-tuned"],
  ["Street Build", "street-tuned"],
  ["Widebody Build", "widebody"],
  ["Show Car Build", "show-car"],
  ["Heavy Build", "heavy"],
  ["Custom Luxury Build", "custom-luxury"],
  ["Futuristic Build", "futuristic"],
];

export const entries = presets.map(([name, level]) => ({
  ...fixtureBase("preset", "vehicles", bankId("preset", "vehicles", name), name),
  data: {
    targets: ["/vehicles/*/modification"],
    values: {
      modificationLevel: level,
      preserveLayers: ["paint", "wrap", "livery", "decals"],
    },
  },
}));
