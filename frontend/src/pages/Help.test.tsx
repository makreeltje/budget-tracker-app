import { describe, expect, it } from "vitest";
import { SHOTS } from "./Help";
import SIZES from "../assets/help/sizes.json";

const FILES = import.meta.glob("../assets/help/*.webp");

describe("de screenshots op de Uitleg-pagina", () => {
  // Elk plaatje bestaat vier keer (telefoon/laptop, licht/donker) en heeft zijn echte
  // pixelmaten nodig tegen verspringen. Een ontbrekend bestand zou pas in de browser
  // opvallen, als een kapot plaatje op één apparaat in één thema.
  const shots = Object.values(SHOTS).flatMap((list) => list ?? []);

  it("heeft ze", () => {
    expect(shots.length).toBeGreaterThan(0);
  });

  for (const { name } of shots) {
    it(`${name}: vier bestanden en de maten`, () => {
      for (const device of ["laptop", "telefoon"]) {
        for (const theme of ["", "-dark"]) {
          expect(FILES[`../assets/help/${name}-${device}${theme}.webp`], `${name}-${device}${theme}`).toBeDefined();
        }
        expect(SIZES[`${name}-${device}` as keyof typeof SIZES], `${name}-${device}`).toBeDefined();
      }
    });
  }
});
