import { describe, expect, it } from "vitest";
import {
  verificarCodigo,
  sugerir,
  explicarExcel,
  explicarFormula,
} from "./index";

const todo = (lang: string, t: string) => verificarCodigo(lang, t).diagnosticos;

/** Código bien escrito: no debe marcar nada (ni errores ni avisos). */
const BIEN: Record<string, string[]> = {
  excel: [
    "=SUMA(A2:A10)",
    '=SUMAR.SI(A2:A10,"x",B2:B10)',
    '=SI(A2>0;"Sí";"No")',
    "=BUSCARV(A2,Tabla1[#Todo],2,FALSO)",
    "=LET(x,A1*2,y,x+1,y*3)",
    '=SI.ERROR(BUSCARV(A2,D:E,2,0),"")',
    "='Planilla marzo'!C3*2",
    '=SI(\n  A2>0,\n  "x",\n  "y"\n)',
    '=SUMAPRODUCTO((A2:A10="x")*(B2:B10))',
    '=XLOOKUP(A2,B:B,C:C,"",0)',
    '=TEXTO(HOY(),"dd/mm/aaaa")',
    '=A2&" "&B2',
    "Nota: CTS semestral\n=B2/12*C2",
    "=SUMA(A2:A10)*0.5\n=PROMEDIO(B1:B5)",
    "=-A1+10%",
    "=FILTRAR(A2:C10,B2:B10>5)",
    '=SI(Y(A2>=18,B2="Activo"),C2*1.1,C2)',
  ],
  dax: [
    "Total Ventas = SUM(Ventas[Monto])",
    "Margen % = DIVIDE([Utilidad], [Total Ventas])",
    "Ventas Lima = CALCULATE([Total Ventas], 'Tabla Ventas'[Región] = \"Lima\")",
    "Medida =\nVAR Total = SUM(Ventas[Monto])\nVAR Meta = 1000\nRETURN\n    DIVIDE(Total, Meta)",
    'Activos = COUNTROWS(FILTER(Empleados, Empleados[Estado] = "Activo" && Empleados[Sueldo] > 1130))',
    "Rotación = DIVIDE([Ceses], AVERAGEX(VALUES(Calendario[Mes]), [Headcount]))",
    "Total = SUMX(Planilla, Planilla[Horas] * Planilla[Tarifa])\n\nPromedio = AVERAGE(Planilla[Sueldo])",
  ],
  python: [
    "def calcular_cts(sueldo, meses):\n    return sueldo / 12 * meses\n",
    'import pandas as pd\ndf = pd.read_csv("planilla.csv")\nprint(df.head())\n',
    "for i in range(10):\n    if i % 2 == 0:\n        print(i)\n    else:\n        pass\n",
    "class Trabajador:\n    def __init__(self, nombre):\n        self.nombre = nombre\n",
    'x = (1 +\n     2)\ntotal = {"a": 1, "b": 2}\n',
    'try:\n    x = int("5")\nexcept ValueError as e:\n    print(e)\nfinally:\n    print("fin")\n',
    'activo = True\nif activo and not False:\n    print(f"hola {activo}")\n',
    "cuadrado = lambda x: x ** 2\nlista = [n for n in range(5) if n > 1]\n",
    'with open("a.txt") as f:\n    datos = f.read()\n',
    "if x := 5:\n    print(x)\n",
  ],
  sql: [
    "SELECT nombre, sueldo FROM empleados WHERE area = 'Nóminas' ORDER BY sueldo DESC;",
    "SELECT area, SUM(sueldo) AS total\nFROM empleados\nWHERE activo = 1\nGROUP BY area\nHAVING SUM(sueldo) > 10000\nORDER BY area;",
    "SELECT e.nombre, a.nombre\nFROM empleados e\nJOIN areas a ON a.id = e.area_id\nLEFT JOIN cargos c ON c.id = e.cargo_id;",
    "INSERT INTO empleados (id, nombre, sueldo) VALUES (1, 'Ana', 1500), (2, 'Luis', 1800);",
    "UPDATE empleados SET sueldo = 1600 WHERE id = 7;",
    "SELECT * FROM empleados WHERE fecha_cese IS NULL;",
    "SELECT nombre FROM a UNION ALL SELECT nombre FROM b;",
    "SELECT nombre || ' ' || apellido FROM empleados WHERE sueldo > (SELECT AVG(sueldo) FROM empleados);",
    "WITH t AS (SELECT area, COUNT(*) n FROM empleados GROUP BY area)\nSELECT * FROM t WHERE n > 5;",
    "SELECT ROW_NUMBER() OVER (PARTITION BY area ORDER BY sueldo DESC) AS puesto FROM empleados;",
  ],
  plsql: [
    "CREATE OR REPLACE PACKAGE pkg AS\n  FUNCTION f(p NUMBER) RETURN NUMBER;\nEND pkg;\n/",
    "CREATE OR REPLACE PACKAGE BODY pkg AS\n  FUNCTION f(p NUMBER) RETURN NUMBER IS\n  BEGIN\n    RETURN p * 2;\n  END f;\nEND pkg;\n/",
    "DECLARE\n  v_total NUMBER := 0;\nBEGIN\n  FOR r IN (SELECT sueldo FROM empleados) LOOP\n    v_total := v_total + r.sueldo;\n  END LOOP;\n  IF v_total > 1000 THEN\n    DBMS_OUTPUT.PUT_LINE(v_total);\n  ELSIF v_total > 0 THEN\n    NULL;\n  END IF;\nEND;",
  ],
  typescript: [
    "function cts(sueldo: number, meses: number): number {\n  return (sueldo / 12) * meses\n}\n",
    'interface Trabajador { nombre: string; sueldo: number }\nconst t: Trabajador = { nombre: "Ana", sueldo: 1500 }\nconsole.log(t)\n',
    "const doble = (x: number) => x * 2\nconst lista = [1, 2, 3].map(doble)\n",
    'if (a === 1) {\n  console.log(`total: ${a}`)\n} else if (a > 2) {\n  console.log("x")\n}\n',
  ],
  javascript: [
    'const re = /a+b/g\nconst x = "texto".replace(re, "")\nconsole.log(x)\n',
    'async function f() {\n  const r = await fetch("/api")\n  return r.json()\n}\n',
  ],
  json: [
    '{\n  "nombre": "Ana",\n  "sueldo": 1500.5,\n  "activo": true,\n  "areas": ["RR. HH.", "Nóminas"],\n  "jefe": null\n}',
    '[1, 2, {"a": -3e2}]',
  ],
  cpp: [
    "#include <iostream>\nint main() {\n  double sueldo = 1500;\n  std::cout << sueldo * 2 << std::endl;\n  return 0;\n}\n",
    "#include <vector>\nusing namespace std;\nint suma(vector<int> v) {\n  int t = 0;\n  for (int x : v) {\n    t += x;\n  }\n  return t;\n}\n",
    "int main() {\n  int i = 0;\n  while (i < 10) {\n    i++;\n  }\n  if (i > 5)\n    i = 0;\n  else\n    i = 1;\n  return 0;\n}\n",
  ],
  r: [
    'sueldos <- c(1200, 1500, 2300)\nmedia <- mean(sueldos)\nif (media > 1130) {\n  print("Mayor")\n} else {\n  print("Menor")\n}\n',
    'library(dplyr)\ndf %>% filter(area == "Lima") %>% summarise(total = sum(sueldo))\n',
    "for (i in 1:10) {\n  print(i)\n}\nf <- function(x) x * 2\n",
  ],
  vbnet: [
    'Sub Calcular()\n    Dim i As Long\n    Dim ws As Worksheet\n    Set ws = Worksheets("Planilla")\n    For i = 2 To 100\n        If ws.Cells(i, 2).Value > 1130 Then\n            ws.Cells(i, 3).Value = "Mayor"\n        ElseIf ws.Cells(i, 2).Value = 0 Then\n            ws.Cells(i, 3).Value = "Sin dato"\n        Else\n            ws.Cells(i, 3).Value = "Menor"\n        End If\n    Next i\n    MsgBox "Listo"\nEnd Sub',
    "Function Cts(sueldo As Double, meses As Integer) As Double\n    Cts = sueldo / 12 * meses\nEnd Function",
    'Sub X()\n    If a > 0 Then Exit Sub\n    With Range("A1")\n        .Value = 1\n    End With\n    Select Case a\n        Case 1: b = 2\n        Case Else\n            b = 3\n    End Select\n    Do While a < 5\n        a = a + 1\n    Loop\nEnd Sub',
  ],
};

/** Código con errores: [lenguaje, código, texto que debe aparecer en algún error]. */
const MAL: [string, string, RegExp][] = [
  ["excel", "=SUMAA(A1:A3)", /Quisiste decir SUMA/],
  ["excel", "=SI(A1==2,1,0)", /«==»/],
  ["excel", "=SI(A1>0,1,0,5)", /SI recibe entre 2 y 3/],
  ["excel", "=A1+", /Después de «\+» falta un valor/],
  ["excel", "=SUMA(2 3)", /falta un operador/],
  ["excel", "=SUMA(A0:A5)", /fila 0/],
  ["excel", '=SI(Y(A2>0,B2>0),"ok","no"', /no lo cerraste/],
  ["excel", "=SI(A1=>18,1,0)", /al revés/],
  ["excel", '=SI(A1>0,"a";"b")', /Mezclas separadores/],
  ["excel", "=SI(A1='x',1,0)", /comillas simples/],
  ["excel", "=HOY-A2", /faltan los paréntesis/],
  ["excel", "=SI(A1>0 && B1>0,1,0)", /«&&»/],
  ["excel", "=SUMA(A1:A3", /no lo cerraste/],
  ["excel", '=SI(A2="Sí,1,0)', /no se cierra/],
  ["excel", '=SI(A2>0,“Sí”,"No")', /tipográfica/],
  ["dax", "Total = SUMA(Ventas[Monto])", /en DAX se escribe SUM/],
  ["dax", "Total = CALCULAT([Ventas], Ventas[Año] = 2024)", /CALCULATE/],
  ["dax", "M =\nVAR x = 5\n    x * 2", /falta RETURN/],
  ["dax", "M = DIVIDE([a])", /DIVIDE recibe entre 2 y 3/],
  ["dax", "M = IF([x] != 1, 1, 0)", /«!=»/],
  ["dax", "M = SUM(Ventas[Monto)", /no se cierra con «\]»/],
  ["dax", "= SUM(Ventas[Monto])", /Falta el nombre de la medida/],
  ["python", "if x > 1\n    print(x)\n", /Falta los dos puntos/],
  ["python", 'print "hola"\n', /print va con paréntesis/],
  ["python", "for i in range(10):\nprint(i)\n", /falta el bloque/],
  ["python", "if x = 1:\n    pass\n", /==/],
  ["python", "x = 5\n  y = 6\n", /más sangría/],
  ["python", "if x:\n    pass\nelse if y:\n    pass\n", /elif/],
  ["python", "activo = true\n", /True/],
  ["python", "x = [1, 2 3]\n", /falta algo/],
  ["python", "def f:\n    pass\n", /paréntesis/],
  ["python", "if a && b:\n    pass\n", /and/],
  ["python", 'x = "hola\n', /no se cierra/],
  ["sql", "SELECT nombre, FROM empleados;", /Sobra la coma antes de FROM/],
  ["sql", "SELECT FROM empleados;", /faltan las columnas/],
  ["sql", "SELECT * FORM empleados;", /FROM mal escrito/],
  ["sql", "SELEC * FROM empleados;", /SELECT mal escrito/],
  ["sql", "SELECT * FROM e WHERE fecha_cese = NULL;", /IS NULL/],
  [
    "sql",
    "SELECT area FROM e GROUP BY area WHERE x = 1;",
    /WHERE va antes de GROUP BY/,
  ],
  ["sql", "SELECT area FROM e WHERE SUM(sueldo) > 10 GROUP BY area;", /HAVING/],
  ["sql", "SELECT * FROM e JOIN a WHERE a.id = e.id;", /le falta ON/],
  [
    "sql",
    "INSERT INTO e (id, nombre) VALUES (1, 'Ana', 1500);",
    /2 columnas y 3 valores/,
  ],
  ["sql", "SELECT area FROM e GROUP area;", /va BY/],
  ["sql", "DELETE FROM empleados;", /borra TODAS/],
  ["sql", 'SELECT * FROM e WHERE nombre = "Ana";', /comillas simples/],
  ["sql", "SELECT * FROM e WHERE area = 'Lima;", /no se cierra/],
  ["plsql", "BEGIN\n  IF x > 1\n    y := 1;\n  END IF;\nEND;", /le falta THEN/],
  [
    "plsql",
    "BEGIN\n  IF x > 1 THEN\n    y := 1;\n  ELSEIF x > 0 THEN\n    y := 2;\n  END IF;\nEND;",
    /ELSIF/,
  ],
  ["plsql", "BEGIN\n  LOOP\n    x := x + 1;\nEND;", /cierra un LOOP/],
  ["plsql", "CREATE OR REPLACE PACKAGE pkg AS\n  FUNCTION f(p NUMBER) RETURN NUMBER;\n", /PACKAGE no se cierra/],
  ["plsql", "BEGIN\n  x := 1;\n  y = 2;\nEND;", /:=/],
  ["typescript", "function f(a b) { return a }", /falta algo/],
  ["typescript", "const f = (x: number) => { return x * 2 ", /no lo cerraste/],
  ["javascript", "if (a) {\n  x()\n} elif (b) {\n}", /else if/],
  ["javascript", 'Console.log("x")', /console\.log/],
  ["json", "{'a': 1}", /comillas dobles/],
  ["json", '{"a": 1,}', /Sobra la coma/],
  ["json", '{"a": 1 "b": 2}', /Falta una coma/],
  ["json", '{"a": True}', /true/],
  ["json", "{a: 1}", /va entre comillas dobles/],
  ["json", '{"a": 1} // nota', /comentarios/],
  ["json", "[1, 2", /Falta cerrar la lista/],
  [
    "cpp",
    '#include <iostream>\nint main() {\n  std::cout << "hola" << std::endl\n  return 0;\n}\n',
    /punto y coma/,
  ],
  ["cpp", "#include iostream\n", /entre < >/],
  ["cpp", "int main() {\n  cout << 1;\n  return 0;\n}\n", /std::/],
  ["cpp", "int main() {\n  std::cout >> 1;\n  return 0;\n}\n", /<</],
  ["r", "if x > 1 {\n  print(x)\n}\n", /entre paréntesis/],
  ["r", "if (x = 1) {\n}\n", /==/],
  [
    "r",
    "if (x > 1) {\n  1\n}\nelse {\n  2\n}\n",
    /else está en una línea distinta/,
  ],
  ["r", "x <- c(1 2 3)\n", /falta una coma/],
  ["r", "activo <- true\n", /TRUE/],
  [
    "vbnet",
    "Sub X()\n    If a > 0\n        b = 1\n    End If\nEnd Sub",
    /falta Then/,
  ],
  [
    "vbnet",
    "Sub X()\n    For i = 1 To 10\n        If a Then\n            b = 1\n    Next i\nEnd Sub",
    /falta End If/,
  ],
  ["vbnet", "Sub X()\n    Dim i As Interger\nEnd Sub", /Integer/],
  ["vbnet", 'Sub X()\n    Dim r As Range\n    r = Range("A1")\nEnd Sub', /Set/],
  ["vbnet", "Sub X()\n    If a == 1 Then b = 2\nEnd Sub", /«==»/],
  ["vbnet", 'Sub X()\n    MsgBox "hola"\n', /no se cierra/],
  ["xml", "<a><b></a>", /no se cierra/],
  ["xml", "<a href=x.html>ir</a>", /va entre comillas/],
  ["bash", 'echo "(hola"\necho )', /Sobra/],
];

describe("falsos errores corregidos (2 dic)", () => {
  it("XML: un = dentro de comillas no es otro atributo", () => {
    expect(
      todo(
        "xml",
        '<meta name="viewport" content="width=device-width, initial-scale=1" />',
      ),
    ).toEqual([]);
  });
  it("Bash: las opciones de un case terminan en ) sin (", () => {
    expect(
      todo(
        "bash",
        'case "$1" in\n  cts) echo "CTS" ;;\n  a|b) echo "$(date)" ;;\n  *) echo "otra" ;;\nesac',
      ),
    ).toEqual([]);
  });
});

describe("C++: #include no pide std::", () => {
  it("#include <vector> con std::vector no avisa", () => {
    expect(
      verificarCodigo(
        "cpp",
        "#include <vector>\n#include <string>\n\nstd::vector<std::string> v;",
      ).diagnosticos,
    ).toEqual([]);
  });
  it("vector sin std:: sí avisa", () => {
    expect(
      verificarCodigo(
        "cpp",
        "#include <vector>\nvector<int> v;",
      ).diagnosticos.some((d) => /std::/.test(d.que)),
    ).toBe(true);
  });
});

describe("verificador de código: lo bien escrito no se marca", () => {
  for (const [lang, casos] of Object.entries(BIEN))
    for (const c of casos)
      it(`${lang}: ${c.slice(0, 50).replace(/\n/g, "⏎")}`, () => {
        expect(todo(lang, c).map((d) => `${d.severidad}: ${d.que}`)).toEqual(
          [],
        );
      });
});

describe("verificador de código: los errores se explican", () => {
  for (const [lang, c, re] of MAL)
    it(`${lang}: ${c.slice(0, 50).replace(/\n/g, "⏎")}`, () => {
      const d = todo(lang, c);
      expect(d.length).toBeGreaterThan(0);
      expect(
        d.map((x) => `${x.que} ${x.porque} ${x.hacer}`).join(" | "),
      ).toMatch(re);
      for (const x of d) {
        // cada diagnóstico trae las cuatro partes y una posición válida
        expect(x.que && x.porque && x.como && x.hacer).toBeTruthy();
        expect(x.desde).toBeGreaterThanOrEqual(0);
        expect(x.hasta).toBeGreaterThan(x.desde);
        expect(x.hasta).toBeLessThanOrEqual(c.length);
      }
    });
});

describe("verificador: robustez", () => {
  it("no se cae con textos raros ni largos", () => {
    const raros = [
      "",
      "   ",
      "(((((",
      ")))))",
      '"',
      "'",
      "=",
      "{[(",
      "\u0000\u0001",
      "=SI(".repeat(200),
      "a".repeat(30000),
      "/*",
      '"""',
      "#include",
      "BEGIN END END END",
    ];
    for (const lang of Object.keys(BIEN).concat([
      "xml",
      "css",
      "java",
      "bash",
      "plaintext",
      "markdown",
    ]))
      for (const r of raros)
        expect(() => verificarCodigo(lang, r)).not.toThrow();
  });
  it("es rápido con un bloque grande", () => {
    const big = Array.from(
      { length: 400 },
      (_, i) =>
        `=SI(A${i + 2}>0,SUMA(B${i + 2}:D${i + 2}),BUSCARV(A${i + 2},Hoja2!A:C,3,0))`,
    ).join("\n");
    const t0 = performance.now();
    verificarCodigo("excel", big);
    expect(performance.now() - t0).toBeLessThan(1000);
  });
  it("texto y markdown no se revisan", () => {
    expect(verificarCodigo("plaintext", "cualquier cosa (").revisado).toBe(
      false,
    );
    expect(verificarCodigo("markdown", "# hola (").revisado).toBe(false);
  });
});

describe("autocompletar", () => {
  it("Excel sugiere funciones al escribir =S", () => {
    const p = sugerir("excel", "=S", 2)!;
    expect(p.desde).toBe(1);
    expect(p.items.map((i) => i.texto)).toContain("SUMA");
    expect(p.items.find((i) => i.texto === "SUMA")!.alterno).toBe("SUM");
  });
  it("Excel sugiere en inglés si escribes en inglés", () => {
    const p = sugerir("excel", "=SI(A1>0,VLO", 12)!;
    expect(p.items[0].texto).toBe("VLOOKUP");
  });
  it("Excel no sugiere dentro de un texto ni para celdas", () => {
    expect(sugerir("excel", '=SI(A1="S', 9)).toBeNull();
    expect(sugerir("excel", "=A1", 3)).toBeNull();
  });
  it("DAX y SQL sugieren", () => {
    expect(sugerir("dax", "M = CALC", 8)!.items[0].texto).toMatch(/^CALCULATE/);
    expect(sugerir("sql", "SEL", 3)!.items.map((i) => i.texto)).toContain(
      "SELECT",
    );
    expect(sugerir("sql", "sel", 3)!.items.map((i) => i.texto)).toContain(
      "select",
    );
    expect(sugerir("python", "pri", 3)!.items.map((i) => i.texto)).toContain(
      "print",
    );
  });
});

describe("Excel: fechas escritas como texto", () => {
  const diag = (f: string) => verificarCodigo("excel", f).diagnosticos;
  it("marca una fecha con año de 3 cifras", () => {
    const d = diag('=AÑO("11/12/202")');
    expect(
      d.some(
        (x) => x.severidad === "error" && /no es una fecha válida/.test(x.que),
      ),
    ).toBe(true);
  });
  it("marca un día que no existe en el mes", () => {
    expect(
      diag('=YEAR("31/02/2026")').some((x) => /no existe/.test(x.que)),
    ).toBe(true);
  });
  it("avisa el año de 3 cifras en FECHA", () => {
    expect(
      diag("=FECHA(202,12,11)").some(
        (x) => x.severidad === "aviso" && /2102/.test(x.que),
      ),
    ).toBe(true);
  });
  it("una fecha bien escrita no se marca", () => {
    expect(diag('=AÑO("11/12/2026")')).toEqual([]);
    expect(diag('=SIFECHA("01/01/2020";"01/12/2026";"Y")')).toEqual([]);
  });
});

describe("Excel: qué hace la fórmula", () => {
  it("calcula el año de una fecha escrita", () => {
    const e = explicarFormula('=AÑO("11/12/2026")')!;
    expect(e.resultado).toBe("2026");
    expect(e.funciones[0]).toMatchObject({
      nombre: "AÑO",
      alterno: "YEAR",
      sintaxis: "AÑO(fecha)",
    });
  });
  it("explica y resuelve un SI", () => {
    const e = explicarFormula('=SI(5>3,"Sí","No")')!;
    expect(e.explicacion).toMatch(
      /^Si 5 es mayor que 3, entonces «Sí»; si no, «No»\.$/,
    );
    expect(e.resultado).toMatch(/Sí/);
  });
  it("con una celda da un ejemplo en vez de un resultado", () => {
    const e = explicarFormula("=AÑO(A1)")!;
    expect(e.resultado).toBeUndefined();
    expect(e.ejemplo).toMatch(/A1 tiene 11\/12\/2026.*2026/);
  });
  it("respeta los paréntesis y el orden de las operaciones", () => {
    expect(explicarFormula("=(1+2)*3")!.resultado).toBe("9");
    expect(explicarFormula("=1+2*3")!.resultado).toBe("7");
    expect(explicarFormula("=(1+2)*3")!.explicacion).toMatch(
      /\(1 más 2\) por 3/,
    );
  });
  it("usa la coma decimal cuando la fórmula usa punto y coma", () => {
    expect(explicarFormula("=REDONDEAR(1234,567;2)")!.resultado).toBe(
      "1234,57",
    );
    expect(explicarFormula("=ROUND(1234.567,2)")!.resultado).toBe("1234.57");
  });
  it("errores de Excel y SI.ERROR", () => {
    expect(explicarFormula("=5/0")!.resultado).toBe("#¡DIV/0!");
    expect(explicarFormula('=SI.ERROR(1/0;"error")')!.resultado).toMatch(
      /error/,
    );
  });
  it("explica cada fórmula del bloque con su línea", () => {
    const r = explicarExcel("Notas\n=SUMA(1;2)\nB2: =AÑO(HOY())");
    expect(r.map((x) => x.linea)).toEqual([2, 3]);
    expect(r[0].resultado).toBe("3");
  });
  it("no se cae con fórmulas a medio escribir", () => {
    for (const f of [
      "=",
      "=SI(",
      "=SUMA(1;",
      "=)",
      "=1++",
      '="abc',
      "=A1:",
      "={1;2",
      "=SI(A1>0;;)",
      "=@A1",
      "=-",
      "=1%%",
    ])
      expect(() => explicarFormula(f)).not.toThrow();
  });
});

describe("autocompletar en español e inglés", () => {
  it("=YE propone YEAR con su nombre en español y su sintaxis", () => {
    const y = sugerir("excel", "=YE", 3)!.items.find(
      (i) => i.texto === "YEAR",
    )!;
    expect(y.alterno).toBe("AÑO");
    expect(y.sintaxis).toBe("YEAR(fecha)");
  });
  it("=AÑ propone AÑO", () => {
    expect(sugerir("excel", "=AÑ", 3)!.items[0]).toMatchObject({
      texto: "AÑO",
      alterno: "YEAR",
    });
  });
});
