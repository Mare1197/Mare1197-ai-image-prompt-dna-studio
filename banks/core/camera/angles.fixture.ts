import { cameraEntries } from "../factories";
export const entries = cameraEntries("angles", [
  { name: "Front", height: "eye", angle: "front", framing: "medium" },
  { name: "Rear", height: "eye", angle: "rear", framing: "medium" },
  { name: "Side Profile", height: "eye", angle: "side", framing: "medium" },
  { name: "Front Three-Quarter", height: "wheel", angle: "front-three-quarter", framing: "hero" },
  { name: "Rear Three-Quarter", height: "wheel", angle: "rear-three-quarter", framing: "hero" },
  { name: "Top-Down", height: "overhead", angle: "top-down", framing: "wide" },
  { name: "Dutch Angle", height: "eye", angle: "dutch", framing: "dynamic" },
]);
