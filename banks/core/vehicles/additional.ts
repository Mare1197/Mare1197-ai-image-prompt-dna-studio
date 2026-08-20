import { vehicleEntries } from "../factories";
export const entries = vehicleEntries("additional", [
  { name: "Aston Martin Vantage", manufacturer: "Aston Martin", model: "Vantage", bodyStyle: "coupe" },
  { name: "Chevrolet Corvette Z06", manufacturer: "Chevrolet", model: "Corvette Z06", bodyStyle: "coupe", aliases: ["corvette z06"] },
  { name: "Chevrolet Corvette C8 Stingray", manufacturer: "Chevrolet", model: "Corvette C8 Stingray", generation: "C8", bodyStyle: "coupe", aliases: ["c8 stingray"] },
  { name: "Chevrolet Camaro Z28 1969", manufacturer: "Chevrolet", model: "Camaro Z28", generation: "1969", yearRange: "1969", bodyStyle: "coupe", aliases: ["69 camaro z28"] },
  { name: "Porsche 911 964 Turbo", manufacturer: "Porsche", model: "911 Turbo", generation: "964", bodyStyle: "coupe", aliases: ["964 turbo"] },
  { name: "Porsche 911 992 GT3 RS", manufacturer: "Porsche", model: "911 GT3 RS", generation: "992", bodyStyle: "coupe", aliases: ["992 gt3 rs"] },
  { name: "Audi RS6 Avant", manufacturer: "Audi", model: "RS6 Avant", bodyStyle: "wagon", aliases: ["rs6"] },
  { name: "Volkswagen Golf GTI MK2", manufacturer: "Volkswagen", model: "Golf GTI", generation: "MK2", bodyStyle: "hatchback", aliases: ["mk2 gti"] },
  { name: "Ford Mustang Fastback 1969", manufacturer: "Ford", model: "Mustang Fastback", generation: "1969", yearRange: "1969", bodyStyle: "coupe", aliases: ["69 mustang fastback"] },
  { name: "Dodge Charger R/T 1970", manufacturer: "Dodge", model: "Charger R/T", generation: "1970", yearRange: "1970", bodyStyle: "coupe", aliases: ["70 charger rt"] },
  { name: "Dodge Challenger SRT Hellcat", manufacturer: "Dodge", model: "Challenger SRT Hellcat", bodyStyle: "coupe", aliases: ["hellcat"] },
  { name: "Ferrari F40", manufacturer: "Ferrari", model: "F40", bodyStyle: "coupe", aliases: ["f40"] },
]);
