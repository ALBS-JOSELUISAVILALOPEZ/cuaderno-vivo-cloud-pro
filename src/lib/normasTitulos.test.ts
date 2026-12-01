import { describe, expect, it } from "vitest";
import { cssNorma, NORMAS_TITULOS, numerarTitulos } from "./normasTitulos";

describe("normas de títulos", () => {
  it("IEEE numera I., A., 1), a)", () => {
    expect(numerarTitulos([1, 2, 2, 3, 4, 1, 2], "ieee")).toEqual([
      "I.",
      "A.",
      "B.",
      "1)",
      "a)",
      "II.",
      "A.",
    ]);
  });
  it("decimal e ICONTEC: 1, 1.1, 1.1.1 y reinicia al subir de nivel", () => {
    expect(numerarTitulos([1, 2, 3, 3, 2, 1, 2], "decimal")).toEqual([
      "1",
      "1.1",
      "1.1.1",
      "1.1.2",
      "1.2",
      "2",
      "2.1",
    ]);
    expect(numerarTitulos([1, 2], "icontec")).toEqual(["1", "1.1"]);
  });
  it("APA, Chicago, MLA y libre no numeran", () => {
    for (const id of ["apa7", "chicago", "mla9", "libre", undefined, "otra"])
      expect(numerarTitulos([1, 2], id)).toEqual(["", ""]);
  });
  it("cada norma (menos libre) da CSS para su contenedor", () => {
    expect(cssNorma("libre", ".a", ".b")).toBe("");
    for (const n of NORMAS_TITULOS.filter((x) => x.id !== "libre")) {
      const css = cssNorma(n.id, ".cv-espacio", ".cv-pm");
      expect(css).toContain(".cv-espacio .cv-pm h1");
      // llaves balanceadas
      expect(css.split("{").length).toBe(css.split("}").length);
    }
    expect(cssNorma("apa7", ".x", ".y")).toMatch(
      /h1\{text-align:center;font-weight:700\}/,
    );
    expect(cssNorma("ieee", ".x", ".y")).toMatch(/upper-roman/);
    expect(cssNorma("ieee", ".x", ".y")).toMatch(/counter-set/);
  });
  it("cada norma explica sus niveles y cita su fuente", () => {
    for (const n of NORMAS_TITULOS) {
      expect(n.niveles.length).toBeGreaterThan(0);
      expect(n.fuente.length).toBeGreaterThan(10);
    }
  });
});
