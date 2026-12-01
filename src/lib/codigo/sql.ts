import type { Diagnostico } from './tipos'
import { analizarLexico, comillasTipograficas, damerau, lineaCol } from './comun'

/**
 * Revisa SQL (Oracle, SQL Server, PostgreSQL, MySQL) y PL/SQL. No ejecuta nada ni conoce tus tablas:
 * revisa cómo está escrito.
 */
const CLAVES_INICIO = ['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'CREATE', 'ALTER', 'DROP', 'WITH', 'MERGE', 'BEGIN', 'DECLARE', 'TRUNCATE', 'GRANT', 'COMMIT', 'ROLLBACK', 'EXEC', 'EXECUTE', 'SET', 'USE', 'CALL', 'REPLACE']
const ORDEN = ['SELECT', 'FROM', 'WHERE', 'GROUP BY', 'HAVING', 'ORDER BY']
const AGREGADOS = /\b(SUM|COUNT|AVG|MIN|MAX)\s*\(/gi

interface Palabra {
  w: string
  a: number
  b: number
  prof: number
}

function palabras(L: string, a: number, b: number): Palabra[] {
  const out: Palabra[] = []
  let prof = 0
  const re = /[A-Za-z_][\w$#]*|[()]/g
  re.lastIndex = a
  let m: RegExpExecArray | null
  while ((m = re.exec(L)) && m.index < b) {
    if (m[0] === '(') prof++
    else if (m[0] === ')') prof = Math.max(0, prof - 1)
    else out.push({ w: m[0].toUpperCase(), a: m.index, b: m.index + m[0].length, prof })
  }
  return out
}

/** Sentencias separadas por ; (o por / en una línea sola, como en SQL*Plus). Un bloque BEGIN … END va entero. */
function sentencias(L: string): [number, number][] {
  const out: [number, number][] = []
  let ini = 0
  let prof = 0
  let bloque = 0
  let trasEnd = false
  let anterior = ''
  const re = /[A-Za-z_]\w*|[();]|^[ \t]*\/[ \t]*$/gm
  let m: RegExpExecArray | null
  while ((m = re.exec(L))) {
    const w = m[0].toUpperCase()
    const previa = anterior
    anterior = w
    const despuesDeEnd = trasEnd
    trasEnd = false
    if (w === '(') prof++
    else if (w === ')') prof = Math.max(0, prof - 1)
    else if (w === 'BEGIN' || (w === 'PACKAGE' && (previa === 'CREATE' || previa === 'REPLACE'))) bloque++
    else if ((w === 'CASE' || w === 'LOOP' || w === 'IF') && bloque > 0 && !despuesDeEnd) bloque++
    else if (w === 'END' && bloque > 0) {
      bloque--
      trasEnd = true
    } else if ((w === ';' && prof === 0 && bloque === 0) || w.trim() === '/') {
      out.push([ini, m.index])
      ini = m.index + m[0].length
    }
  }
  if (L.slice(ini).trim()) out.push([ini, L.length])
  return out.filter(([a, b]) => L.slice(a, b).trim())
}

export function verificarSql(texto: string, plsql = false): Diagnostico[] {
  const nombre = plsql ? 'PL/SQL' : 'SQL'
  const lex = analizarLexico(
    texto,
    { comillas: ["'"], escape: 'doble', lineaComentario: ['--'], bloqueComentario: [['/*', '*/']], pares: '()', delimitados: [['"', '"'], ['[', ']'], ['`', '`']] },
    nombre,
  )
  const d: Diagnostico[] = [...lex.diagnosticos, ...comillasTipograficas(texto, nombre)]
  const L = lex.limpio
  const err = (a: number, b: number, que: string, porque: string, como: string, hacer: string, severidad: 'error' | 'aviso' = 'error') =>
    d.push({ desde: a, hasta: Math.max(a + 1, b), severidad, que, porque, como, hacer })

  // operadores de otros lenguajes
  for (const m of L.matchAll(/==|&&/g)) {
    err(m.index!, m.index! + 2, `«${m[0]}» no existe en SQL.`, m[0] === '==' ? 'En SQL se compara con un solo =.' : 'En SQL se usa AND.', m[0] === '==' ? "WHERE area = 'Nóminas'" : 'WHERE sueldo > 1130 AND activo = 1', `Cambia «${m[0]}» por ${m[0] === '==' ? '=' : 'AND'}.`)
  }
  for (const m of L.matchAll(/(<>|!=|=)\s*NULL\b/gi))
    err(m.index!, m.index! + m[0].length, `No se compara con NULL usando «${m[1]}».`, 'NULL significa «sin dato»: nunca es igual ni distinto a nada, así que la condición nunca se cumple.', m[1] === '=' ? 'WHERE fecha_cese IS NULL' : 'WHERE fecha_cese IS NOT NULL', `Usa ${m[1] === '=' ? 'IS NULL' : 'IS NOT NULL'}.`)
  // textos con comillas dobles en comparaciones
  for (const m of texto.matchAll(/(?:=|<>|!=|\bLIKE|\bIN\s*\(|,)\s*("[^"\n]*")/gi)) {
    const pos = m.index! + m[0].lastIndexOf(m[1])
    if (L[pos] !== '"') continue
    if (/^"[A-Za-z_][\w$#]*"$/.test(m[1]) && !/\s/.test(m[1]) && /^"[A-Z_]+"$/.test(m[1])) continue // "COLUMNA" en mayúsculas: identificador
    err(pos, pos + m[1].length, 'Los textos en SQL van entre comillas simples.', 'Las comillas dobles sirven para nombres de columnas o tablas (Oracle, PostgreSQL, SQL Server). Solo MySQL las acepta como texto.', "WHERE area = 'Nóminas'", `Cambia ${m[1]} por '${m[1].slice(1, -1)}'.`, 'aviso')
  }
  // comas: dobles o antes de )
  for (const m of L.matchAll(/,(\s*)(?=\))/g)) err(m.index!, m.index! + 1, 'Sobra la coma antes del paréntesis de cierre.', 'Después de la última columna o valor no va coma.', '(id, nombre, sueldo)', 'Borra la coma que sobra.')
  for (const m of L.matchAll(/,\s*,/g)) err(m.index!, m.index! + m[0].length, 'Hay dos comas seguidas.', 'Entre dos comas falta una columna o un valor.', '(id, nombre, sueldo)', 'Borra una coma o escribe lo que falta.')

  for (const [a, b] of sentencias(L)) {
    const P = palabras(L, a, b)
    if (!P.length) continue
    const prof0 = P[0].prof
    const top = P.filter((p) => p.prof === prof0)
    const primera = top[0]
    // palabra inicial mal escrita
    if (!CLAVES_INICIO.includes(primera.w) && !/^(IF|FOR|WHILE|LOOP|END|ELSE|ELSIF|EXCEPTION|RETURN|DBMS_OUTPUT|OPEN|FETCH|CLOSE|EXIT|NULL|RAISE|GO|SPOOL|PROMPT|DEFINE|EXEC)$/.test(primera.w) && !/^\s*[A-Za-z_][\w.]*\s*:=/.test(L.slice(primera.a, b))) {
      const p = CLAVES_INICIO.map((k) => [k, damerau(primera.w, k)] as const).sort((x, y) => x[1] - y[1])[0]
      if (p[1] <= 2)
        err(primera.a, primera.b, `«${L.slice(primera.a, primera.b)}» parece ${p[0]} mal escrito.`, 'Cada sentencia SQL empieza con una palabra clave escrita exactamente.', `${p[0]} …`, `Cambia «${L.slice(primera.a, primera.b)}» por ${p[0]}.`)
    }
    const tiene = (w: string) => top.some((p) => p.w === w)
    // GROUP / ORDER / PARTITION sin BY
    P.forEach((p, k) => {
      if ((p.w === 'GROUP' || p.w === 'ORDER' || p.w === 'PARTITION') && P[k + 1]?.w !== 'BY')
        err(p.a, p.b, `Después de ${p.w} va BY.`, `Se escribe ${p.w} BY, siempre juntas.`, `${p.w} BY area`, `Escribe BY después de ${p.w}.`)
    })
    // por consulta (cada SELECT de un UNION)
    const consultas: Palabra[][] = [[]]
    for (const p of top) {
      if (p.w === 'UNION' || p.w === 'INTERSECT' || p.w === 'EXCEPT' || p.w === 'MINUS') consultas.push([])
      else consultas[consultas.length - 1].push(p)
    }
    if (primera.w === 'SELECT' || primera.w === 'WITH')
      for (const q of consultas) {
        const sel = q.find((p) => p.w === 'SELECT')
        if (!sel) continue
        const cla = (w: string) => {
          const k = q.findIndex((p, i) => p.w === w.split(' ')[0] && (!w.includes(' ') || q[i + 1]?.w === w.split(' ')[1]))
          return k < 0 ? null : q[k]
        }
        const from = cla('FROM')
        if (!from) {
          const typo = q.find((p) => p.w !== 'FROM' && damerau(p.w, 'FROM') === 1)
          if (typo) err(typo.a, typo.b, `«${L.slice(typo.a, typo.b)}» parece FROM mal escrito.`, 'Después de las columnas va FROM con la tabla de donde salen.', 'SELECT nombre, sueldo FROM empleados', `Cambia por FROM.`)
        } else {
          const lista = L.slice(sel.b, from.a).trim()
          if (!lista || /^(DISTINCT|TOP\s+\d+)$/i.test(lista))
            err(sel.a, from.b, 'Entre SELECT y FROM faltan las columnas.', 'SELECT necesita saber qué columnas mostrar.', 'SELECT nombre, sueldo FROM empleados   (o SELECT * para todas)', 'Escribe las columnas separadas por comas, o *.')
          else if (lista.endsWith(',')) {
            const pos = L.lastIndexOf(',', from.a)
            err(pos, pos + 1, 'Sobra la coma antes de FROM.', 'Después de la última columna no va coma.', 'SELECT nombre, sueldo FROM empleados', 'Borra esa coma.')
          }
        }
        const where = cla('WHERE')
        if (!where) {
          const typo = q.find((p) => p.w !== 'WHERE' && p.w.length >= 4 && damerau(p.w, 'WHERE') === 1)
          if (typo) err(typo.a, typo.b, `«${L.slice(typo.a, typo.b)}» parece WHERE mal escrito.`, 'WHERE es la palabra que filtra filas.', "WHERE area = 'Nóminas'", 'Cambia por WHERE.')
        }
        // orden de las cláusulas (en el orden en que aparecen)
        const vistas = ORDEN.map((w, rango) => ({ w, rango, p: cla(w) }))
          .filter((x): x is { w: string; rango: number; p: Palabra } => !!x.p)
          .sort((x, y) => x.p.a - y.p.a)
        let mayor: { w: string; rango: number } | null = null
        for (const x of vistas) {
          if (mayor && x.rango < mayor.rango)
            err(x.p.a, x.p.b, `${x.w} va antes de ${mayor.w}.`, 'Las partes de una consulta tienen un orden fijo: SELECT, FROM, WHERE, GROUP BY, HAVING, ORDER BY.', 'SELECT area, SUM(sueldo)\nFROM empleados\nWHERE activo = 1\nGROUP BY area\nHAVING SUM(sueldo) > 10000\nORDER BY area', `Mueve ${x.w} antes de ${mayor.w}.`)
          else mayor = x
        }
        // agregados en WHERE
        if (where) {
          const finWhere = Math.min(...[cla('GROUP BY'), cla('HAVING'), cla('ORDER BY')].filter((x): x is Palabra => !!x && x.a > where.a).map((x) => x.a), b)
          const tramo = L.slice(where.b, finWhere)
          let prof = 0
          for (let k = 0; k < tramo.length; k++) {
            if (tramo[k] === '(') prof++
            else if (tramo[k] === ')') prof--
            AGREGADOS.lastIndex = k
            const m = prof === 0 ? AGREGADOS.exec(tramo) : null
            if (m && m.index === k) {
              const p0 = where.b + k
              err(p0, p0 + m[1].length, `${m[1].toUpperCase()} no puede ir en WHERE.`, 'WHERE filtra filas una por una, antes de agrupar; los totales (SUM, COUNT, AVG…) se filtran después, con HAVING.', 'SELECT area, SUM(sueldo)\nFROM empleados\nGROUP BY area\nHAVING SUM(sueldo) > 10000', `Pasa esa condición a HAVING (después de GROUP BY).`)
              break
            }
          }
        }
        const having = cla('HAVING')
        if (having && !cla('GROUP BY'))
          err(having.a, having.b, 'HAVING sin GROUP BY.', 'HAVING filtra grupos; si no agrupas, normalmente lo que querías era WHERE.', 'SELECT area, COUNT(*) FROM empleados GROUP BY area HAVING COUNT(*) > 5', 'Agrega GROUP BY o cambia HAVING por WHERE.', 'aviso')
        // JOIN sin ON
        q.forEach((p, k) => {
          if (p.w !== 'JOIN') return
          const antes = q[k - 1]?.w
          if (antes === 'CROSS' || antes === 'NATURAL') return
          const resto = q.slice(k + 1)
          const sig = resto.findIndex((x) => ['JOIN', 'WHERE', 'GROUP', 'ORDER', 'HAVING', 'LEFT', 'RIGHT', 'INNER', 'FULL', 'CROSS', 'UNION'].includes(x.w))
          const tramo = sig < 0 ? resto : resto.slice(0, sig)
          if (!tramo.some((x) => x.w === 'ON' || x.w === 'USING'))
            err(p.a, p.b, 'A este JOIN le falta ON.', 'JOIN une dos tablas y necesita saber por qué columna se relacionan.', 'FROM empleados e\nJOIN areas a ON a.id = e.area_id', 'Escribe ON con la condición que relaciona las tablas.')
        })
      }
    if (primera.w === 'INSERT') {
      const t = L.slice(a, b)
      const m = t.match(/\(([^()]*)\)\s*VALUES\s*([\s\S]*)$/i)
      if (m) {
        const cols = m[1].split(',').length
        const tuplas = [...m[2].matchAll(/\(((?:[^()]|\([^()]*\))*)\)/g)]
        for (const tu of tuplas) {
          let prof = 0
          let n = 1
          for (const c of tu[1]) {
            if (c === '(') prof++
            else if (c === ')') prof--
            else if (c === ',' && prof === 0) n++
          }
          if (n !== cols) {
            const pos = a + t.indexOf(tu[0], t.search(/VALUES/i))
            err(pos, pos + tu[0].length, `Hay ${cols} columna${cols === 1 ? '' : 's'} y ${n} valor${n === 1 ? '' : 'es'}.`, 'INSERT pone cada valor en la columna de la misma posición; si no coinciden, falla.', "INSERT INTO empleados (id, nombre, sueldo)\nVALUES (1, 'Ana', 1500)", 'Revisa que haya un valor por cada columna, en el mismo orden.')
          }
        }
      }
    }
    if (primera.w === 'UPDATE') {
      if (!tiene('SET')) err(primera.a, primera.b, 'A este UPDATE le falta SET.', 'UPDATE necesita saber qué columna cambiar y con qué valor.', "UPDATE empleados SET sueldo = 1600 WHERE id = 7", 'Escribe SET columna = valor.')
      else if (!tiene('WHERE')) err(primera.a, primera.b, 'UPDATE sin WHERE cambia TODAS las filas.', 'Sin WHERE no hay filtro: se modifica la tabla entera.', 'UPDATE empleados SET sueldo = 1600 WHERE id = 7', 'Si es a propósito, está bien; si no, agrega WHERE con la condición.', 'aviso')
    }
    if (primera.w === 'DELETE') {
      if (P[1]?.w !== 'FROM' && L.slice(primera.b, P[1]?.a ?? b).includes('*'))
        err(primera.a, primera.b, 'DELETE no lleva *.', 'DELETE borra filas completas; el * es de Access.', 'DELETE FROM empleados WHERE id = 7', 'Borra el *.')
      if (!tiene('WHERE')) err(primera.a, primera.b, 'DELETE sin WHERE borra TODAS las filas.', 'Sin WHERE no hay filtro: se vacía la tabla.', 'DELETE FROM empleados WHERE fecha_cese < DATE \'2020-01-01\'', 'Si es a propósito, está bien; si no, agrega WHERE.', 'aviso')
    }
  }

  // PL/SQL: bloques y asignaciones
  if (plsql || /\bBEGIN\b/i.test(L)) {
    const P = palabras(L, 0, L.length)
    const pila: Palabra[] = []
    for (let k = 0; k < P.length; k++) {
      const p = P[k]
      const sig = P[k + 1]?.w
      if (p.w === 'END') {
        const tipo = sig === 'IF' || sig === 'LOOP' || sig === 'CASE' ? sig : 'BEGIN'
        const abierto = pila.pop()
        if (!abierto) err(p.a, p.b, `Sobra este END${tipo !== 'BEGIN' ? ' ' + tipo : ''}.`, 'No hay ningún bloque abierto que cerrar.', 'BEGIN\n  …\nEND;', 'Bórralo o revisa qué bloque querías cerrar.')
        else if ((abierto.w === 'BEGIN' || abierto.w === 'PACKAGE' ? 'BEGIN' : abierto.w) !== tipo && !(abierto.w === 'CASE' && tipo === 'BEGIN'))
          err(p.a, P[k + 1]?.b ?? p.b, `Este END${tipo !== 'BEGIN' ? ' ' + tipo : ''} cierra un ${abierto.w} (línea ${lineaCol(texto, abierto.a).linea}).`, `Cada bloque se cierra con su propio END: IF con END IF, LOOP con END LOOP, BEGIN con END.`, 'IF x > 0 THEN\n  …\nEND IF;', abierto.w === 'IF' ? 'Antes de este END falta END IF;.' : abierto.w === 'LOOP' ? 'Antes de este END falta END LOOP;.' : `Cámbialo por END${abierto.w === 'BEGIN' ? '' : ' ' + abierto.w}.`)
        if (tipo !== 'BEGIN') k++
        continue
      }
      // un paquete (especificación o cuerpo) se abre con CREATE … PACKAGE … AS y se cierra con END nombre;
      if (p.w === 'BEGIN' || (p.w === 'PACKAGE' && ['CREATE', 'REPLACE'].includes(P[k - 1]?.w ?? ''))) pila.push(p)
      else if (p.w === 'IF' && P[k - 1]?.w !== 'END' && P[k - 1]?.w !== 'EXISTS') {
        pila.push(p)
        // falta THEN
        const resto = P.slice(k + 1)
        const fin = resto.findIndex((x) => ['THEN', 'END', 'ELSE', 'ELSIF', 'BEGIN', 'LOOP'].includes(x.w))
        if (fin < 0 || resto[fin].w !== 'THEN') err(p.a, p.b, 'A este IF le falta THEN.', 'En PL/SQL la condición termina con THEN.', 'IF v_sueldo > 1130 THEN\n  …\nEND IF;', 'Escribe THEN después de la condición.')
      } else if (p.w === 'LOOP' && P[k - 1]?.w !== 'END') pila.push(p)
      else if (p.w === 'CASE' && P[k - 1]?.w !== 'END') pila.push(p)
      else if ((p.w === 'ELSEIF' || (p.w === 'ELSE' && sig === 'IF')) && pila.some((x) => x.w === 'IF'))
        err(p.a, sig === 'IF' ? P[k + 1].b : p.b, `En PL/SQL se escribe ELSIF.`, 'ELSIF es una sola palabra y sin la E de «else».', 'IF nota >= 14 THEN\n  …\nELSIF nota >= 11 THEN\n  …\nEND IF;', 'Cámbialo por ELSIF.')
    }
    for (const p of pila)
      if (p.w === 'PACKAGE') err(p.a, p.b, 'Este PACKAGE no se cierra.', 'Un paquete termina con END y su nombre.', 'CREATE OR REPLACE PACKAGE pkg_planilla AS\n  …\nEND pkg_planilla;\n/', 'Agrega END nombre_del_paquete; al final.')
      else err(p.a, p.b, `Este ${p.w} no se cierra.`, `Falta ${p.w === 'BEGIN' ? 'END;' : `END ${p.w};`} al final del bloque.`, p.w === 'IF' ? 'IF x > 0 THEN\n  …\nEND IF;' : p.w === 'LOOP' ? 'LOOP\n  …\n  EXIT WHEN i > 10;\nEND LOOP;' : 'BEGIN\n  …\nEND;', `Agrega ${p.w === 'BEGIN' ? 'END;' : `END ${p.w};`} donde termina.`)
    if (plsql) {
      // asignación con = en vez de :=
      const lineas = L.split('\n')
      let pos = 0
      let prev = ''
      let dentro = 0
      for (const l of lineas) {
        if (/\bBEGIN\b/i.test(l)) dentro++
        const m = l.match(/^\s*([A-Za-z_][\w.]*)\s*=(?!=)/)
        if (m && dentro > 0 && /(;|\bBEGIN|\bTHEN|\bELSE|\bLOOP)\s*$/i.test(prev.trim() || ';') && !/^(IF|WHEN|AND|OR|WHERE|SET|ON)$/i.test(m[1])) {
          const p0 = pos + m[0].length - 1
          err(p0, p0 + 1, 'En PL/SQL se asigna con :=', 'El = solo compara; para guardar un valor en una variable se usa dos puntos e igual.', 'v_total := v_sueldo * 2;', 'Cambia = por :=.')
        }
        if (l.trim()) prev = l
        pos += l.length + 1
      }
    }
  }
  return d
}
