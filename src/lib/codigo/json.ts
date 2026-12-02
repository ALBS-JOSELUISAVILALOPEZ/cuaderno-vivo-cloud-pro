import type { Diagnostico } from './tipos'
import { comillasTipograficas } from './comun'

/**
 * Lector de JSON propio, para explicar el primer error con palabras claras (JSON.parse solo dice
 * «Unexpected token»). Se detiene en el primer error de estructura.
 */
class Fallo extends Error {
  constructor(public diag: Diagnostico) {
    super(diag.que)
  }
}

const EJEMPLO = '{\n  "nombre": "Ana",\n  "sueldo": 1500.5,\n  "activo": true,\n  "areas": ["RR. HH.", "Nóminas"]\n}'

export function verificarJson(texto: string): Diagnostico[] {
  const d: Diagnostico[] = comillasTipograficas(texto, 'JSON')
  if (d.length) return d
  let i = 0
  const err = (desde: number, hasta: number, que: string, porque: string, hacer: string, como = EJEMPLO): never => {
    throw new Fallo({ desde, hasta: Math.max(desde + 1, hasta), severidad: 'error', que, porque, como, hacer })
  }
  const espacios = () => {
    for (;;) {
      while (i < texto.length && /\s/.test(texto[i])) i++
      if (texto.startsWith('//', i) || texto.startsWith('/*', i)) {
        const fin = texto.startsWith('//', i) ? texto.indexOf('\n', i) : texto.indexOf('*/', i) + 2
        err(i, fin < 0 ? texto.length : fin, 'JSON no admite comentarios.', 'El formato JSON es solo datos; los comentarios // o /* */ lo vuelven inválido.', 'Borra el comentario (o guárdalo como un dato más: "nota": "…").')
      }
      return
    }
  }
  const valor = (): void => {
    espacios()
    const c = texto[i]
    if (c === '{') return objeto()
    if (c === '[') return lista()
    if (c === '"') return cadena()
    if (c === "'") err(i, texto.indexOf("'", i + 1) + 1 || i + 1, 'JSON solo acepta comillas dobles.', 'Las comillas simples son de JavaScript o Python, no de JSON.', "Cambia las ' por \".")
    if (c === '-' || /\d/.test(c ?? '')) return numero()
    const m = texto.slice(i).match(/^[A-Za-z_]\w*/)
    if (m) {
      const w = m[0]
      if (w === 'true' || w === 'false' || w === 'null') {
        i += w.length
        return
      }
      const bueno = /^true$/i.test(w) ? 'true' : /^false$/i.test(w) ? 'false' : /^(null|none|nil|undefined)$/i.test(w) ? 'null' : ''
      if (bueno) err(i, i + w.length, `En JSON se escribe ${bueno}, en minúsculas.`, `JSON solo conoce true, false y null (en minúsculas). «${w}» viene de otro lenguaje.`, `Cambia «${w}» por ${bueno}.`)
      if (/^(NaN|Infinity)$/.test(w)) err(i, i + w.length, `JSON no admite ${w}.`, 'Solo se permiten números normales.', 'Usa null si el dato no existe, o un número.')
      err(i, i + w.length, `«${w}» no es un valor de JSON.`, 'Los textos en JSON siempre van entre comillas dobles.', `Escríbelo como "${w}".`)
    }
    if (c === undefined) err(Math.max(0, texto.length - 1), texto.length, 'El JSON termina antes de tiempo: falta un valor.', 'Después de los dos puntos o de una coma debe venir un valor.', 'Completa el valor o borra la coma que sobra.')
    if (c === '}' || c === ']') err(i, i + 1, `Antes de «${c}» falta un valor (o sobra una coma).`, 'JSON no permite comas al final de una lista u objeto.', 'Borra la coma que está antes del cierre.')
    err(i, i + 1, `«${c}» no va aquí.`, 'En este lugar JSON espera un valor: un texto entre comillas, un número, true, false, null, { } o [ ].', 'Revisa este carácter.')
  }
  const cadena = () => {
    const ini = i
    i++
    while (i < texto.length) {
      const c = texto[i]
      if (c === '\\') {
        const e = texto[i + 1]
        if (!e || !'"\\/bfnrtu'.includes(e)) err(i, i + 2, `«\\${e ?? ''}» no es un escape válido en JSON.`, 'Dentro de un texto, la barra invertida solo puede ir antes de " \\ / b f n r t u.', 'Si es una ruta de Windows, escribe la barra dos veces: "C:\\\\Planillas".')
        i += e === 'u' ? 6 : 2
        continue
      }
      if (c === '\n') err(ini, i, 'El texto no se cierra en la misma línea.', 'En JSON un texto no puede partirse en varias líneas.', 'Cierra las comillas antes del salto de línea (usa \\n si necesitas un salto dentro del texto).')
      if (c === '"') {
        i++
        return
      }
      i++
    }
    err(ini, i, 'El texto que empieza aquí no se cierra.', 'Cada texto empieza y termina con comillas dobles.', 'Agrega " al final del texto.')
  }
  const numero = () => {
    const m = texto.slice(i).match(/^-?(0|[1-9]\d*)(\.\d+)?([eE][+-]?\d+)?/)
    if (!m) err(i, i + 1, 'Número mal escrito.', 'Un número JSON es como 15, -3, 0.5 o 1e3.', 'Revisa el número.')
    const sig = texto[i + m![0].length]
    if (/^-?0\d/.test(texto.slice(i))) err(i, i + 2, 'Un número no puede empezar con 0.', 'JSON no admite ceros a la izquierda (como 007).', 'Quita los ceros del inicio, o escríbelo como texto: "007".')
    if (sig === '.') err(i, i + m![0].length + 1, 'El número termina en punto.', 'Después del punto decimal deben ir cifras.', 'Escribe 1.0 o 1.')
    i += m![0].length
  }
  const objeto = () => {
    const ini = i
    i++
    const claves = new Map<string, number>()
    espacios()
    if (texto[i] === '}') {
      i++
      return
    }
    for (;;) {
      espacios()
      if (texto[i] === '}') err(i - 1, i + 1, 'Sobra la coma antes de }.', 'JSON no permite una coma después del último dato.', 'Borra la última coma.')
      if (texto[i] !== '"') {
        const m = texto.slice(i).match(/^'?([\wÁÉÍÓÚÑáéíóúñ]+)'?/)
        if (m) err(i, i + m[0].length, `La clave ${m[1]} va entre comillas dobles.`, 'En JSON los nombres de los campos siempre llevan comillas dobles.', `Escribe "${m[1]}".`)
        err(i, i + 1, texto[i] === undefined ? 'Falta cerrar el objeto con }.' : 'Aquí va el nombre del campo entre comillas.', 'Cada objeto es una lista de "clave": valor separados por comas.', texto[i] === undefined ? `Agrega } para cerrar el objeto que empieza en la posición ${ini + 1}.` : 'Escribe "clave": valor.')
      }
      const k0 = i
      cadena()
      const clave = texto.slice(k0, i)
      if (claves.has(clave))
        d.push({ desde: k0, hasta: i, severidad: 'aviso', que: `La clave ${clave} está repetida.`, porque: 'Si una clave se repite, la mayoría de programas se queda solo con el último valor.', como: EJEMPLO, hacer: 'Cambia el nombre de una de las dos o júntalas.' })
      claves.set(clave, k0)
      espacios()
      if (texto[i] !== ':') err(i, i + 1, `Después de ${clave} faltan los dos puntos (:).`, 'Cada campo se escribe "clave": valor.', 'Escribe : entre la clave y el valor.')
      i++
      valor()
      espacios()
      if (texto[i] === ',') {
        i++
        continue
      }
      if (texto[i] === '}') {
        i++
        return
      }
      if (texto[i] === '"') err(i - 1, i + 1, 'Falta una coma entre dos campos.', 'Los campos de un objeto se separan con comas.', 'Escribe , al final del campo anterior.')
      err(i, i + 1, texto[i] === undefined ? 'Falta cerrar el objeto con }.' : `«${texto[i]}» no va aquí: después de un valor va una coma o }.`, 'Cada objeto termina con }.', texto[i] === undefined ? 'Agrega } al final.' : 'Pon una coma si sigue otro campo, o } si terminó.')
    }
  }
  const lista = () => {
    i++
    espacios()
    if (texto[i] === ']') {
      i++
      return
    }
    for (;;) {
      espacios()
      if (texto[i] === ']') err(i - 1, i + 1, 'Sobra la coma antes de ].', 'JSON no permite una coma después del último elemento.', 'Borra la última coma.')
      valor()
      espacios()
      if (texto[i] === ',') {
        i++
        continue
      }
      if (texto[i] === ']') {
        i++
        return
      }
      if (texto[i] !== undefined && /["\d[{tfn-]/.test(texto[i])) err(i - 1, i + 1, 'Falta una coma entre dos elementos.', 'Los elementos de una lista se separan con comas.', 'Escribe , entre los dos.')
      err(i, i + 1, texto[i] === undefined ? 'Falta cerrar la lista con ].' : `«${texto[i]}» no va aquí: después de un elemento va una coma o ].`, 'Cada lista termina con ].', texto[i] === undefined ? 'Agrega ] al final.' : 'Pon una coma si sigue otro elemento, o ] si terminó.')
    }
  }
  try {
    espacios()
    if (i >= texto.length) return d
    valor()
    espacios()
    if (i < texto.length) err(i, i + 1, 'Hay algo más después del final del JSON.', 'Un JSON tiene un solo valor principal (un objeto { } o una lista [ ]).', 'Si son varios objetos, ponlos dentro de una lista: [ {…}, {…} ].')
  } catch (e) {
    if (e instanceof Fallo) d.push(e.diag)
    else throw e
  }
  return d
}
