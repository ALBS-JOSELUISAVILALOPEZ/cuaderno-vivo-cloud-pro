import { describe, expect, it } from "vitest";
import {
  ACCIONES,
  armarAccion,
  armarLlamada,
  armarReferencia,
  ayudaArgumento,
  casillasDe,
  leerArgumentos,
} from "./plantillas";
import { verificarCodigo } from "./index";
import { FUNCIONES_DAX, FUNCIONES_EXCEL } from "./catalogo";

describe("acciones guiadas", () => {
  for (const [lang, lista] of Object.entries(ACCIONES))
    for (const a of lista)
      it(`${lang}: ${a.nombre} queda bien escrita`, () => {
        const codigo = armarAccion(a, {});
        for (const campo of a.campos)
          expect(codigo).not.toContain(`{${campo.id}}`);
        for (const campo of a.campos)
          expect(a.codigo).toContain(`{${campo.id}}`);
        const errores = verificarCodigo(lang, codigo).diagnosticos.filter(
          (d) => d.severidad === "error",
        );
        expect(errores.map((d) => d.que)).toEqual([]);
      });
});

describe("crear fórmula", () => {
  it("lee los datos de la sintaxis", () => {
    expect(
      leerArgumentos("prueba_lógica, valor_si_verdadero, [valor_si_falso]"),
    ).toEqual([
      { nombre: "prueba_lógica", opcional: false, repetible: false },
      { nombre: "valor_si_verdadero", opcional: false, repetible: false },
      { nombre: "valor_si_falso", opcional: true, repetible: false },
    ]);
    expect(
      leerArgumentos("número1, [número2], …").map((a) => a.repetible),
    ).toEqual([false, true]);
    expect(
      leerArgumentos("[parámetro1, …], cálculo").map((a) => a.nombre),
    ).toEqual(["parámetro1", "cálculo"]);
  });
  it("repite el grupo correcto de datos", () => {
    const nombres = (args: string, extra: number) =>
      casillasDe(leerArgumentos(args), extra).map((c) => c.nombre);
    expect(nombres("número1, [número2], …", 2)).toEqual([
      "número1",
      "número2",
      "número3",
      "número4",
    ]);
    expect(nombres("rango_suma, rango_criterios1, criterio1, …", 1)).toEqual([
      "rango_suma",
      "rango_criterios1",
      "criterio1",
      "rango_criterios2",
      "criterio2",
    ]);
    expect(
      nombres("expresión, valor1, resultado1, …, [predeterminado]", 1),
    ).toEqual([
      "expresión",
      "valor1",
      "resultado1",
      "valor2",
      "resultado2",
      "predeterminado",
    ]);
  });
  it("cada dato de cada función tiene una explicación", () => {
    for (const f of [...FUNCIONES_EXCEL, ...FUNCIONES_DAX])
      for (const a of leerArgumentos(f.args))
        expect(ayudaArgumento(a.nombre).length).toBeGreaterThan(10);
    expect(ayudaArgumento("[número2]")).toMatch(/número/);
    expect(ayudaArgumento("matriz_tabla")).toMatch(/\$/);
  });
  it("arma la llamada y quita los opcionales vacíos del final", () => {
    expect(armarLlamada("SI", ["A1>0", '"Sí"', ""], ",")).toBe(
      'SI(A1>0, "Sí")',
    );
    expect(armarLlamada("SI", ["A1>0", "", '"No"'], ";")).toBe(
      'SI(A1>0; ; "No")',
    );
  });
  it("arma referencias a otra hoja", () => {
    expect(armarReferencia("", "a1", "b10", false)).toBe("A1:B10");
    // las cuatro formas de F4
    expect(armarReferencia("", "B2", "", "todo")).toBe("$B$2");
    expect(armarReferencia("", "B2", "", "fila")).toBe("B$2");
    expect(armarReferencia("", "B2", "", "columna")).toBe("$B2");
    expect(armarReferencia("", "$B$2", "", "no")).toBe("B2");
    expect(armarReferencia("", "A", "A", "columna")).toBe("$A:$A");
    expect(armarReferencia("Hoja2", "A1", "", true)).toBe("Hoja2!$A$1");
    expect(armarReferencia("Hoja 1", "A2", "D100", true)).toBe(
      "'Hoja 1'!$A$2:$D$100",
    );
    expect(armarReferencia("Ventas d'Ana", "A", "A", false)).toBe(
      "'Ventas d''Ana'!A:A",
    );
    expect(
      armarReferencia("Datos", "A1", "", false, "Planilla 2026.xlsx"),
    ).toBe("'[Planilla 2026.xlsx]Datos'!A1");
    // una hoja que parece celda va entre comillas
    expect(armarReferencia("AB12", "A1", "", false)).toBe("'AB12'!A1");
  });
  it("las fórmulas armadas pasan el verificador", () => {
    const f = `=${armarLlamada("BUSCARV", ["A2", armarReferencia("Hoja 1", "A2", "D100", true), "3", "FALSO"], ",")}`;
    expect(verificarCodigo("excel", f).diagnosticos).toEqual([]);
  });
});
