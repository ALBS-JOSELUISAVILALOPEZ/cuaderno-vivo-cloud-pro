/**
 * Estilos de títulos según normas de trabajos escritos. Solo cambian cómo se VEN los títulos
 * (y su numeración); el nivel (Título 1, 2, 3…) no cambia, así que el índice sigue igual.
 */

export type IdNorma =
  | "libre"
  | "apa7"
  | "chicago"
  | "mla9"
  | "ieee"
  | "icontec"
  | "vancouver"
  | "harvard"
  | "iso690"
  | "acs"
  | "decimal";

export interface NormaTitulos {
  id: IdNorma;
  nombre: string;
  /** Cómo se ve cada nivel, en palabras. */
  niveles: string[];
  fuente: string;
  /** Numeración que la norma pone delante del título. */
  numeracion?: "ieee" | "decimal";
  /** Hay versiones o variantes: revisa lo que pide tu institución. */
  verifica?: string;
  /** No cambia el tamaño de los títulos (solo les pone número). */
  conservaTamanos?: boolean;
  /** Es una norma de citas: el formato de títulos es uno común, no de la norma. */
  deCitas?: boolean;
}

export const NORMAS_TITULOS: NormaTitulos[] = [
  {
    id: "libre",
    nombre: "Libre (como hasta ahora)",
    niveles: ["Títulos grandes en negrita, cada nivel más pequeño."],
    fuente: "Estilo propio del cuaderno.",
  },
  {
    id: "apa7",
    nombre: "APA 7",
    niveles: [
      "Nivel 1: centrado, negrita.",
      "Nivel 2: a la izquierda, negrita.",
      "Nivel 3: a la izquierda, negrita cursiva.",
      "Nivel 4: con sangría, negrita, termina en punto.",
      "Nivel 5: con sangría, negrita cursiva, termina en punto.",
    ],
    fuente:
      "Manual de Publicaciones de la APA, 7.ª ed., sección 2.27. Todos del tamaño del texto, con mayúscula en las palabras principales.",
    verifica:
      "En APA los niveles 4 y 5 van en la misma línea que el párrafo; aquí quedan en su propia línea. El punto final lo escribes tú.",
  },
  {
    id: "chicago",
    nombre: "Chicago / Turabian",
    niveles: [
      "Nivel 1: centrado, negrita.",
      "Nivel 2: centrado, sin negrita.",
      "Nivel 3: a la izquierda, negrita.",
      "Nivel 4: a la izquierda, sin negrita.",
      "Nivel 5: negrita, al inicio del párrafo, termina en punto.",
    ],
    fuente:
      "Turabian, Manual for Writers, 9.ª ed., sección A.2.2 (Chicago no obliga un sistema; este es el sugerido).",
    verifica:
      "Chicago acepta negrita o cursiva en los niveles 1, 3 y 5: aquí se usa negrita.",
  },
  {
    id: "mla9",
    nombre: "MLA 9",
    niveles: [
      "Nivel 1: a la izquierda, negrita.",
      "Nivel 2: a la izquierda, cursiva.",
      "Nivel 3: centrado, negrita.",
      "Nivel 4: centrado, cursiva.",
      "Nivel 5: a la izquierda, subrayado.",
    ],
    fuente:
      "MLA Handbook, 9.ª ed., sección 1.10 (MLA no obliga un sistema; este es el ejemplo que da).",
  },
  {
    id: "ieee",
    nombre: "IEEE",
    niveles: [
      "Nivel 1: I., II.… centrado, en versalitas.",
      "Nivel 2: A., B.… a la izquierda, cursiva.",
      "Nivel 3: 1), 2)… con sangría, cursiva.",
      "Nivel 4: a), b)… con sangría, cursiva.",
    ],
    fuente: "Plantilla y guía de autores de IEEE para artículos.",
    numeracion: "ieee",
  },
  {
    id: "icontec",
    nombre: "ICONTEC (NTC 1486)",
    niveles: [
      "Nivel 1: 1, 2… centrado, MAYÚSCULAS, negrita.",
      "Nivel 2: 1.1… a la izquierda, negrita.",
      "Nivel 3: 1.1.1… a la izquierda, sin negrita.",
      "Nivel 4: 1.1.1.1… a la izquierda, cursiva.",
    ],
    fuente:
      "NTC 1486 (presentación de trabajos escritos, Colombia), con numeración NTC 1075.",
    numeracion: "decimal",
    verifica:
      "Cada universidad y cada edición de la NTC 1486 cambian detalles: verifica con la guía que te piden.",
  },
  {
    id: "vancouver",
    nombre: "Vancouver (ciencias de la salud)",
    niveles: [
      "Nivel 1: 1, 2… a la izquierda, MAYÚSCULAS, negrita.",
      "Nivel 2: 1.1… a la izquierda, negrita.",
      "Nivel 3: 1.1.1… a la izquierda, negrita cursiva.",
      "Nivel 4: 1.1.1.1… a la izquierda, cursiva.",
    ],
    fuente:
      "Recomendaciones del ICMJE (normas Vancouver): citas numeradas y estructura IMRyD (Introducción, Métodos, Resultados y Discusión).",
    numeracion: "decimal",
    deCitas: true,
    verifica:
      "Vancouver es una norma de citas: no dice cómo se ven los títulos. Este es un formato común en tesis de salud; verifica con la guía de tu revista o universidad.",
  },
  {
    id: "harvard",
    nombre: "Harvard (autor-fecha)",
    niveles: [
      "Nivel 1: 1, 2… a la izquierda, negrita, algo más grande.",
      "Nivel 2: 1.1… a la izquierda, negrita.",
      "Nivel 3: 1.1.1… a la izquierda, negrita cursiva.",
      "Nivel 4: 1.1.1.1… a la izquierda, cursiva.",
    ],
    fuente:
      "Harvard no tiene un manual único: cada universidad publica su guía (citas autor-fecha). Este formato de títulos es el habitual en informes.",
    numeracion: "decimal",
    deCitas: true,
    verifica:
      "Es una norma de citas: los títulos los define tu institución. Verifica con su guía.",
  },
  {
    id: "iso690",
    nombre: "ISO 690 (con numeración ISO 2145)",
    niveles: [
      "Nivel 1: 1, 2… sin cambiar el tamaño.",
      "Nivel 2: 1.1… sin cambiar el tamaño.",
      "Nivel 3: 1.1.1… sin cambiar el tamaño.",
      "Nivel 4: 1.1.1.1… sin cambiar el tamaño.",
    ],
    fuente:
      "ISO 690:2021 (citas y referencias) junto con ISO 2145 (numeración de las divisiones de un documento).",
    numeracion: "decimal",
    conservaTamanos: true,
    deCitas: true,
    verifica:
      "ISO 690 solo trata de citas y referencias; por eso los títulos se numeran con ISO 2145.",
  },
  {
    id: "acs",
    nombre: "ACS (química)",
    niveles: [
      "Nivel 1: ■ MAYÚSCULAS, negrita (INTRODUCCIÓN, PARTE EXPERIMENTAL…).",
      "Nivel 2: a la izquierda, negrita, termina en punto.",
      "Nivel 3: a la izquierda, cursiva, termina en punto.",
    ],
    fuente:
      "ACS Guide to Scholarly Communication (American Chemical Society) y el formato de los artículos de sus revistas.",
    verifica:
      "Así se ven en los artículos publicados; para el manuscrito cada revista puede pedir algo más simple. El punto final de los niveles 2 y 3 lo escribes tú.",
  },
  {
    id: "decimal",
    nombre: "Numeración decimal (ISO 2145)",
    niveles: ["1, 1.1, 1.1.1… delante de cada título, sin cambiar su tamaño."],
    fuente: "ISO 2145: numeración de divisiones en documentos escritos.",
    numeracion: "decimal",
    conservaTamanos: true,
  },
];

/** Normas de citas que no dicen cómo se ven los títulos (para explicarlo en Ajustes). */
export const NOTA_NORMAS_CITAS =
  "Vancouver, Harvard e ISO 690 son normas de citas y referencias: no fijan cómo se ven los títulos. En la lista llevan un formato común (con numeración decimal, ISO 2145) y la nota «verifica»: usa lo que pida tu institución.";

/** Lo que dice la lista de títulos de la barra para cada nivel (1 a 6) con esta norma. */
export function etiquetasNiveles(id?: string): string[] {
  const n = normaTitulos(id);
  return [1, 2, 3, 4, 5, 6].map((k) => {
    if (n.id === "libre") return `Título ${k}`;
    const linea = n.niveles[k - 1];
    if (!linea) return `Título ${k} · sin formato propio en ${n.nombre.split(" (")[0]}`;
    const desc = linea.replace(/^Nivel \d+:\s*/, "").replace(/\.$/, "");
    return `Título ${k} · ${desc}`;
  });
}

export const normaTitulos = (id?: string): NormaTitulos =>
  NORMAS_TITULOS.find((n) => n.id === id) ?? NORMAS_TITULOS[0];

const ROMANOS: [number, string][] = [
  [1000, "M"],
  [900, "CM"],
  [500, "D"],
  [400, "CD"],
  [100, "C"],
  [90, "XC"],
  [50, "L"],
  [40, "XL"],
  [10, "X"],
  [9, "IX"],
  [5, "V"],
  [4, "IV"],
  [1, "I"],
];
function romano(n: number): string {
  let s = "";
  for (const [v, r] of ROMANOS)
    while (n >= v) {
      s += r;
      n -= v;
    }
  return s;
}
const letra = (n: number) => String.fromCharCode(64 + ((n - 1) % 26) + 1);

/** Numera una lista de niveles de título (en orden) como lo haría la norma. */
export function numerarTitulos(niveles: number[], id?: string): string[] {
  const n = normaTitulos(id).numeracion;
  if (!n) return niveles.map(() => "");
  const c = [0, 0, 0, 0, 0, 0, 0];
  return niveles.map((nivel) => {
    const k = Math.max(1, Math.min(6, nivel));
    c[k]++;
    for (let j = k + 1; j < c.length; j++) c[j] = 0;
    if (n === "decimal") return c.slice(1, k + 1).join(".");
    if (k === 1) return `${romano(c[1])}.`;
    if (k === 2) return `${letra(c[2])}.`;
    if (k === 3) return `${c[3]})`;
    if (k === 4) return `${letra(c[4]).toLowerCase()})`;
    return "";
  });
}

/**
 * CSS de la norma. contenedor: el elemento que tiene todas las caras (ahí empiezan los contadores);
 * bloque: el elemento que tiene el texto de cada cara.
 */
export function cssNorma(
  id: string | undefined,
  contenedor: string,
  bloque: string,
): string {
  const norma = normaTitulos(id);
  if (norma.id === "libre") return "";
  const h = (n: number | string) => `${contenedor} ${bloque} h${n}`;
  const todos = [1, 2, 3, 4, 5, 6].map(h).join(",");
  const reglas: string[] = [];
  if (!norma.conservaTamanos)
    reglas.push(
      `${todos}{font-size:1em;letter-spacing:normal;text-transform:none;color:inherit;font-style:normal;text-decoration:none}`,
    );
  const estilo: Record<IdNorma, string[]> = {
    libre: [],
    decimal: [],
    iso690: [],
    vancouver: [
      "text-align:left;font-weight:700;text-transform:uppercase",
      "text-align:left;font-weight:700",
      "text-align:left;font-weight:700;font-style:italic",
      "text-align:left;font-weight:400;font-style:italic",
    ],
    harvard: [
      "text-align:left;font-weight:700;font-size:1.25em",
      "text-align:left;font-weight:700;font-size:1.1em",
      "text-align:left;font-weight:700;font-style:italic",
      "text-align:left;font-weight:400;font-style:italic",
    ],
    acs: [
      "text-align:left;font-weight:700;text-transform:uppercase",
      "text-align:left;font-weight:700",
      "text-align:left;font-weight:400;font-style:italic",
    ],
    apa7: [
      "text-align:center;font-weight:700",
      "text-align:left;font-weight:700",
      "text-align:left;font-weight:700;font-style:italic",
      "text-indent:0.5in;font-weight:700",
      "text-indent:0.5in;font-weight:700;font-style:italic",
    ],
    chicago: [
      "text-align:center;font-weight:700",
      "text-align:center;font-weight:400",
      "text-align:left;font-weight:700",
      "text-align:left;font-weight:400",
      "font-weight:700",
    ],
    mla9: [
      "text-align:left;font-weight:700",
      "text-align:left;font-weight:400;font-style:italic",
      "text-align:center;font-weight:700",
      "text-align:center;font-weight:400;font-style:italic",
      "text-align:left;font-weight:400;text-decoration:underline",
    ],
    ieee: [
      "text-align:center;font-weight:400;font-variant:small-caps",
      "text-align:left;font-weight:400;font-style:italic",
      "text-indent:1em;font-weight:400;font-style:italic",
      "text-indent:2em;font-weight:400;font-style:italic",
    ],
    icontec: [
      "text-align:center;font-weight:700;text-transform:uppercase",
      "text-align:left;font-weight:700",
      "text-align:left;font-weight:400",
      "text-align:left;font-weight:400;font-style:italic",
    ],
  };
  estilo[norma.id].forEach((css, i) => reglas.push(`${h(i + 1)}{${css}}`));
  if (norma.id === "acs")
    reglas.push(`${h(1)}:not([data-continuacion])::before{content:"■";margin-right:0.5em}`);
  if (norma.numeracion) {
    // la numeración sigue de una cara a la siguiente: los contadores viven en el contenedor
    // (counter-set, no counter-reset, para no crear contadores nuevos en cada cara)
    reglas.push(`${contenedor}{counter-reset:cvt1 cvt2 cvt3 cvt4 cvt5}`);
    const sin = ":not([data-continuacion])";
    reglas.push(
      `${h(1)}${sin}{counter-increment:cvt1;counter-set:cvt2 0 cvt3 0 cvt4 0 cvt5 0}`,
    );
    reglas.push(
      `${h(2)}${sin}{counter-increment:cvt2;counter-set:cvt3 0 cvt4 0 cvt5 0}`,
    );
    reglas.push(
      `${h(3)}${sin}{counter-increment:cvt3;counter-set:cvt4 0 cvt5 0}`,
    );
    reglas.push(`${h(4)}${sin}{counter-increment:cvt4;counter-set:cvt5 0}`);
    const antes = (n: number, contenido: string) =>
      `${h(n)}${sin}::before{content:${contenido};margin-right:0.5em}`;
    if (norma.numeracion === "ieee") {
      reglas.push(antes(1, `counter(cvt1, upper-roman) "."`));
      reglas.push(antes(2, `counter(cvt2, upper-alpha) "."`));
      reglas.push(antes(3, `counter(cvt3) ")"`));
      reglas.push(antes(4, `counter(cvt4, lower-alpha) ")"`));
    } else {
      reglas.push(antes(1, `counter(cvt1)`));
      reglas.push(antes(2, `counter(cvt1) "." counter(cvt2)`));
      reglas.push(
        antes(3, `counter(cvt1) "." counter(cvt2) "." counter(cvt3)`),
      );
      reglas.push(
        antes(
          4,
          `counter(cvt1) "." counter(cvt2) "." counter(cvt3) "." counter(cvt4)`,
        ),
      );
    }
  }
  return reglas.join("\n");
}
