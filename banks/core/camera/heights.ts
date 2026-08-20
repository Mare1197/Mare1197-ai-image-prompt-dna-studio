import { cameraEntries } from "../factories";
export const entries = cameraEntries("heights", [
  { name: "Ground Level", height: "ground", angle: "level", framing: "wide" },
  { name: "Wheel Level", height: "wheel", angle: "level", framing: "hero" },
  { name: "Eye Level", height: "eye", angle: "level", framing: "medium" },
  { name: "Elevated", height: "elevated", angle: "downward", framing: "wide" },
  { name: "Drone Overhead", height: "drone", angle: "top-down", framing: "extreme-wide" },
]);
