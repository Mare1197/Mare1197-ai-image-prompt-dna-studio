import { cameraEntries } from "../factories";
export const entries = cameraEntries("lenses", [
  { name: "Macro Detail", height: "subject", angle: "detail", framing: "macro", lensCharacter: "macro" },
  { name: "Wide Environmental", height: "eye", angle: "three-quarter", framing: "wide", lensCharacter: "wide-angle" },
  { name: "Natural Standard", height: "eye", angle: "front", framing: "medium", lensCharacter: "standard" },
  { name: "Compressed Telephoto", height: "eye", angle: "side", framing: "long", lensCharacter: "telephoto" },
  { name: "Extreme Wide", height: "low", angle: "dynamic", framing: "extreme-wide", lensCharacter: "ultra-wide" },
]);
