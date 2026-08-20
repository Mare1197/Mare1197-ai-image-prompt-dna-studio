import { bankId } from "../factories";
import { fixtureBase } from "../fixture-base";

const modifications = [
  { name: "Light Modification", level: "light", features: ["wheels", "subtle stance", "intake"] },
  { name: "Moderate Modification", level: "moderate", features: ["wheels", "stance", "aero"] },
  { name: "Heavy Modification", level: "heavy", features: ["coherent body kit", "wheels", "aero", "cooling"] },
  { name: "Drift-Tuned", level: "drift-tuned", features: ["low stance", "steering angle", "drift wheels", "rear tires", "cooling", "cage"] },
  { name: "Track-Tuned", level: "track-tuned", features: ["track aero", "brakes", "tires", "cooling", "cage"] },
  { name: "Street-Tuned", level: "street-tuned", features: ["road stance", "wheels", "subtle aero", "exhaust"] },
  { name: "Widebody", level: "widebody", features: ["coherent widebody kit", "wide wheels", "fender fitment"] },
  { name: "Show Car", level: "show-car", features: ["presentation stance", "detailed finish", "custom interior"] },
  { name: "Custom Luxury", level: "custom-luxury", features: ["premium materials", "refined wheels", "bespoke finish"] },
  { name: "Off-Road", level: "off-road", features: ["rally tires", "protective aero", "functional ride height"] },
  { name: "Futuristic", level: "futuristic", features: ["advanced aero", "future lighting", "technical surfaces"] },
  { name: "Concept", level: "concept", features: ["coherent concept body", "experimental aero", "prototype details"] },
];

export const entries = modifications.map(({ name, level, features }) => ({
  ...fixtureBase("vehicle", "modifications", bankId("vehicle", "modifications", name), name),
  data: { kind: "modification", level, coherentFeatures: features },
}));
