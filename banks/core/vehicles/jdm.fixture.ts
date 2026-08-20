import { vehicleEntries } from "../factories";
export const entries = vehicleEntries("mazda", [
  { name: "Mazda RX-7 FD", manufacturer: "Mazda", model: "RX-7", generation: "FD", bodyStyle: "coupe", aliases: ["rx7 fd", "fd3s"] },
  { name: "Mazda RX-7 FC", manufacturer: "Mazda", model: "RX-7", generation: "FC", bodyStyle: "coupe", aliases: ["rx7 fc", "fc3s"] },
  { name: "Mazda RX-8", manufacturer: "Mazda", model: "RX-8", bodyStyle: "coupe", aliases: ["rx8"] },
]);
