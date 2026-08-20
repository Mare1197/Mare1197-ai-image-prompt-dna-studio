import { bankId } from "../factories";
import { fixtureBase } from "../fixture-base";

const combinations = [
  {
    name: "Cinematic Halation",
    styleIds: [bankId("style", "cinematic", "Cinematic Realism")],
    effectIds: [bankId("effect", "optical", "Halation")],
  },
  {
    name: "Neon Automotive Rain",
    styleIds: [bankId("style", "automotive", "Cyber Automotive")],
    effectIds: [
      bankId("effect", "atmosphere-weather", "Rain"),
      bankId("effect", "surfaces", "Wet Road"),
    ],
  },
  {
    name: "Luxury Noir Chrome",
    styleIds: [bankId("style", "noir-dark", "Black-Chrome Luxury")],
    effectIds: [bankId("effect", "surfaces", "Black Chrome")],
  },
  {
    name: "Analog Editorial Grain",
    styleIds: [bankId("style", "analog-film", "Analog Editorial")],
    effectIds: [bankId("effect", "film-analog", "Fine Grain")],
  },
  {
    name: "Futuristic Holographic Interface",
    styleIds: [
      bankId(
        "style",
        "futuristic-science-fiction",
        "Holographic Futurism",
      ),
    ],
    effectIds: [bankId("effect", "holographic-digital", "HUD Panels")],
  },
];

export const entries = combinations.map(({ name, styleIds, effectIds }) => ({
  ...fixtureBase(
    "combination",
    "approved",
    bankId("combination", "approved", name),
    name,
  ),
  compatibleItems: [...styleIds, ...effectIds],
  data: { styleIds, effectIds },
}));
