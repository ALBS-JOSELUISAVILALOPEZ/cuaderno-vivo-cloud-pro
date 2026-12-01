import { parser } from "@lezer/cpp";
import type { Diagnostico } from "./tipos";
import { analizarLexico, comillasTipograficas, lineaCol } from "./comun";
import { erroresLezer } from "./lezer";
import { PALABRAS } from "./catalogo";

const CLAVES = (PALABRAS.cpp ?? [])
  .map((p) => p.texto)
  .filter((x) => /^[a-z]+$/.test(x));

/** Líneas que no necesitan ; al final. */
const SIN_PUNTO =
  /^(#|if\b|else\b|for\b|while\b|do\b|switch\b|case\b|default\b|try\b|catch\b|namespace\b|template\b|public:|private:|protected:|class\b|struct\b|enum\b|union\b|\/\/)/;

export function verificarCpp(texto: string): Diagnostico[] {
  const lex = analizarLexico(
    texto,
    {
      comillas: ['"', "'"],
      escape: "barra",
      lineaComentario: ["//"],
      bloqueComentario: [["/*", "*/"]],
    },
    "C++",
  );
  const d: Diagnostico[] = [
    ...lex.diagnosticos,
    ...comillasTipograficas(texto, "C++"),
  ];
  const L = lex.limpio;
  const marcadas = new Set<number>();
  const marcar = (x: Diagnostico) => {
    d.push(x);
    const l = lineaCol(texto, x.desde).linea;
    marcadas.add(l);
    marcadas.add(l + 1);
  };
  for (const m of L.matchAll(/^\s*#\s*include\s+([^<"\s][^\s]*)/gm)) {
    const pos = m.index! + m[0].lastIndexOf(m[1]);
    marcar({
      desde: pos,
      hasta: pos + m[1].length,
      severidad: "error",
      que: "El nombre de la biblioteca va entre < > o entre comillas.",
      porque:
        '#include necesita saber dónde buscar: < > para las del sistema, " " para tus archivos.',
      como: '#include <iostream>\n#include "planilla.h"',
      hacer: `Escribe <${m[1]}>.`,
    });
  }
  // falta ; al final de la línea
  const lineas = L.split("\n");
  let pos = 0;
  let prof = 0;
  for (let n = 0; n < lineas.length; n++) {
    const l = lineas[n];
    const t = l.trim();
    const profIni = prof;
    for (const c of l) {
      if (c === "(" || c === "[") prof++;
      else if (c === ")" || c === "]") prof = Math.max(0, prof - 1);
    }
    const sig =
      lineas
        .slice(n + 1)
        .find((x) => x.trim())
        ?.trim() ?? "";
    if (
      t &&
      profIni === 0 &&
      prof === 0 &&
      !SIN_PUNTO.test(t) &&
      /[\w\]"']$|\+\+$|--$|\)$/.test(t) &&
      !/^[{.,?:<>=+\-*/&|]/.test(sig) &&
      !(
        /\)$/.test(t) &&
        (sig.startsWith("{") ||
          /^(int|void|double|float|bool|char|auto|long|std::|string|unsigned|static|const)\b/.test(
            t,
          ))
      ) &&
      !/^(else|do)$/.test(t)
    ) {
      const fin = pos + l.trimEnd().length;
      marcar({
        desde: fin - 1,
        hasta: fin,
        severidad: "error",
        que: `Falta el punto y coma (;) al final de la línea ${n + 1}.`,
        porque:
          "En C++ cada instrucción termina con ;. Sin él, el compilador junta esta línea con la siguiente y da error.",
        como: "int total = sueldo * 2;\nstd::cout << total << std::endl;",
        hacer: "Escribe ; al final de la línea.",
      });
    }
    pos += l.length + 1;
  }
  // los #include <vector> o <string> no cuentan: ahí el nombre va sin std::
  const sinStd = L.replace(/std::\w+|^\s*#.*$/gm, (x) => " ".repeat(x.length));
  if (
    /\b(cout|cin|endl|string|vector)\b/.test(sinStd) &&
    !/using\s+namespace\s+std\s*;/.test(L)
  ) {
    const m = sinStd.match(/\b(cout|cin|endl|string|vector)\b/);
    if (m)
      d.push({
        desde: m.index!,
        hasta: m.index! + m[0].length,
        severidad: "aviso",
        que: `«${m[0]}» necesita std:: delante.`,
        porque:
          "Las herramientas de la biblioteca estándar viven en el espacio de nombres std.",
        como: 'std::cout << "Hola" << std::endl;   (o al inicio: using namespace std;)',
        hacer: `Escribe std::${m[0]} o agrega «using namespace std;» después de los #include.`,
      });
  }
  for (const m of L.matchAll(/\bcout\s*>>|\bcin\s*<</g))
    marcar({
      desde: m.index!,
      hasta: m.index! + m[0].length,
      severidad: "error",
      que: m[0].includes("cout")
        ? "cout usa << (hacia la salida)."
        : "cin usa >> (hacia la variable).",
      porque: "Las flechas indican hacia dónde van los datos.",
      como: "std::cout << total;\nstd::cin >> sueldo;",
      hacer: m[0].includes("cout") ? "Cambia >> por <<." : "Cambia << por >>.",
    });
  if (!lex.diagnosticos.length)
    d.push(
      ...erroresLezer(parser, texto, "C++", {
        ejemplo:
          "#include <iostream>\nint main() {\n  double sueldo = 1500;\n  std::cout << sueldo * 2 << std::endl;\n  return 0;\n}",
        claves: CLAVES,
        saltar: (p) => marcadas.has(lineaCol(texto, p).linea),
      }),
    );
  return d;
}
