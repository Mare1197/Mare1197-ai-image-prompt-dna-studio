import { garmentEntries } from "../factories";
export const entries = [
  ...garmentEntries("skirts-dresses", [
    "Mini Skirt", "Pleated Mini-Skirt", "Fitted Mini-Skirt",
    "Leather Mini-Skirt", "Satin Mini-Skirt", "Technical Mini-Skirt",
    "Racing Mini-Skirt", "Wrap Skirt", "Pencil Skirt", "Asymmetric Skirt",
  ], "bottom"),
  ...garmentEntries("skirts-dresses", [
    "Short Fitted Dress", "Bodycon Dress", "Satin Dress", "Cocktail Dress",
    "Futuristic Technical Dress",
  ], "base"),
];
