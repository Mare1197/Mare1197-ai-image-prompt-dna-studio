import { garmentEntries } from "../factories";
export const entries = [
  ...garmentEntries("tops-layers", [
    "Crop Top", "Racing Top", "Technical Top", "Fitted Top", "Tank Top",
    "Corset Top", "Bustier Top", "Satin Top", "Fitted Long-Sleeve Top",
  ], "top"),
  ...garmentEntries("tops-layers", [
    "Racing Jacket", "Leather Jacket", "Technical Jacket", "Bomber Jacket",
    "Blazer", "Transparent Jacket", "Reflective Jacket",
    "Holographic Jacket", "Long Coat",
  ], "outerwear"),
];
