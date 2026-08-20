import { vehicleEntries } from "../factories";
export const entries = vehicleEntries("bmw", [
  { name: "BMW M3 E30", manufacturer: "BMW", model: "M3", generation: "E30", bodyStyle: "coupe", aliases: ["e30 m3"] },
  { name: "BMW M3 E36", manufacturer: "BMW", model: "M3", generation: "E36", bodyStyle: "coupe", aliases: ["e36 m3"] },
  { name: "BMW M3 E46", manufacturer: "BMW", model: "M3", generation: "E46", bodyStyle: "coupe", aliases: ["e46 m3"] },
  { name: "BMW M4", manufacturer: "BMW", model: "M4", generation: null, bodyStyle: "coupe", aliases: ["m4"] },
]);
