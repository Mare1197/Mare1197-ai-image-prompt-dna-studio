import { fixtureBase } from "../fixture-base";

export const entries = [
  {
    ...fixtureBase(
      "wardrobe",
      "footwear",
      "footwear-vulcanized-low",
      "Slim Vulcanized Low-Top",
    ),
    aliases: ["vans style low top"],
    data: {
      kind: "footwear",
      adultOnly: false,
      silhouette: "low-profile-sneaker",
      soleProfile: "thin",
    },
  },
  {
    ...fixtureBase(
      "wardrobe",
      "footwear",
      "footwear-slim-stiletto",
      "Slim Stiletto",
    ),
    data: {
      kind: "footwear",
      adultOnly: true,
      silhouette: "stiletto",
      soleProfile: "thin",
    },
  },
  ...[
    ["Slim Pump", "slim-pump"],
    ["Pointed Heel", "slim-pump"],
    ["Strappy Heel", "slim-sandal"],
    ["Ankle-Strap Heel", "slim-sandal"],
    ["Slingback Heel", "slim-pump"],
    ["Slim Heeled Sandal", "slim-sandal"],
    ["Slim Heeled Ankle Boot", "slim-heeled-boot"],
    ["Slim Heeled Knee Boot", "slim-heeled-boot"],
    ["Slim Heeled Thigh Boot", "slim-heeled-boot"],
    ["Vans-Style Low-Top", "low-profile-sneaker"],
    ["Old Skool-Style Sneaker", "low-profile-sneaker"],
    ["Authentic-Style Sneaker", "flat-canvas"],
    ["Sk8-Hi-Style Shoe", "slim-high-top"],
    ["Flat Canvas Sneaker", "flat-canvas"],
    ["Slim Skate Sneaker", "low-profile-sneaker"],
    ["Slim Vulcanized Sneaker", "low-profile-sneaker"],
    ["Slim High-Top Sneaker", "slim-high-top"],
    ["Minimal Leather Sneaker", "minimal-leather"],
    ["Retro Low-Profile Sneaker", "low-profile-sneaker"],
  ].map(([displayName, silhouette]) => ({
    ...fixtureBase(
      "wardrobe",
      "footwear",
      `footwear-${displayName.toLocaleLowerCase("en").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}`,
      displayName,
    ),
    data: {
      kind: "footwear",
      adultOnly: false,
      silhouette,
      soleProfile: "thin",
    },
  })),
];
