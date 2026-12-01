import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
import { ArrowDown, ArrowUp, BarChart3, Check, ClipboardCheck, Copy, ExternalLink, GraduationCap, History, ListChecks, RotateCcw, Sparkles, Timer, Trash2 } from 'lucide-react'
import { Modal, Campo } from './Modal'
import { caraDestino, editorDestino, textoSeleccionado } from './util'
import { carasDeCuaderno, getStore, numeracion, useStore } from '../../store/useStore'
import { cuadernosEnAlcance } from '../../lib/indice'
import { leerClave, escribirClave } from '../../lib/storage'
import { copiarAlPortapapeles } from '../../lib/archivos'
import { uid } from '../../lib/ids'
import { leerAjustesIA, pedirIA, proveedor as datosProveedor, puedePedir, PROVEEDORES, type ProveedorIA } from '../../lib/ia'
import { guardarEstados, guardarPropias, leerEstados, leerPropias, type EstadoTarjeta } from '../../lib/repaso'
import { verificarCodigo } from '../../lib/codigo'
import { diaLargo, horaCorta } from '../../lib/calc/historial'
import {
  agregarAlHistorial,
  armarResultado,
  CERRADAS,
  corregirLocal,
  DIFICULTADES,
  dominio,
  duracion,
  ENFOQUES,
  instruccionCorreccion,
  instruccionCuestionario,
  LENGUAJES_EJERCICIO,
  materialDeCaras,
  mezclar,
  nota,
  parsearCorreccion,
  parsearCuestionario,
  pesoFallos,
  respondida,
  textoCorrecto,
  textoRespuesta,
  TIPOS_PREGUNTA,
  type Correccion,
  type Dificultad,
  type Enfoque,
  type Pregunta,
  type RespuestaAlumno,
  type TipoPregunta,
} from '../../lib/cuestionario'
import type { ResultadoCuestionario } from '../../types'

type Alcance = 'seleccion' | 'cara' | 'hoja' | 'cuaderno' | 'libro' | 'tomo' | 'global' | 'hoy' | 'ninguno'
type Pestana = 'nuevo' | 'historial' | 'tablero'

/** Cuestionario que se está respondiendo; se guarda en este equipo para no perderlo si se cierra la ventana. */
interface EnCurso {
  id: string
  titulo: string
  alcance: string
  preguntas: Pregunta[]
  respuestas: Record<string, RespuestaAlumno>
  /** Segundos ya usados antes de la última apertura (el tiempo se detiene con la ventana cerrada). */
  usados: number
  limiteMin: number
  correcciones?: Record<string, Correccion>
  entregado?: boolean
  pasadasARepaso?: boolean
}

const CLAVE_EN_CURSO = 'cuestionario:enCurso'
const TIPOS_DEFECTO: TipoPregunta[] = ['unica', 'varias', 'vf', 'corta', 'completar']
const HISTORIAL_VACIO: ResultadoCuestionario[] = []
const LETRAS = 'ABCDEFGH'

/** Azar con semilla (para que las definiciones de «relacionar» no cambien de lugar en cada pintado). */
function azarCon(semilla: string): () => number {
  let h = 1779033703 ^ semilla.length
  for (let i = 0; i < semilla.length; i++) h = Math.imul(h ^ semilla.charCodeAt(i), 3432918353)
  return () => {
    h = Math.imul(h ^ (h >>> 16), 2246822507)
    h = Math.imul(h ^ (h >>> 13), 3266489909)
    return ((h ^= h >>> 16) >>> 0) / 4294967296
  }
}

/** Orden inicial para «ordenar»: mezclado y nunca ya resuelto. */
function desordenar(orden: string[]): string[] {
  for (let k = 0; k < 6; k++) {
    const m = mezclar(orden)
    if (m.some((x, i) => x !== orden[i])) return m
  }
  return [...orden.slice(1), orden[0]]
}

const mananaTemprano = () => {
  const d = new Date()
  d.setHours(24, 0, 0, 0)
  return d.getTime()
}

const icono = (p: number | null | undefined) => (p === null || p === undefined ? '…' : p >= 1 ? '✓' : p > 0 ? '½' : '✗')
const claseNota = (p: number | null | undefined) => (p === null || p === undefined ? 'pendiente' : p >= 1 ? 'bien' : p > 0 ? 'medio' : 'mal')

export function DialogoCuestionario({ caraId: caraInicial, alcance: alcanceInicial }: { caraId?: string; alcance?: string }) {
  const b = useStore((s) => s.biblioteca)
  const cuadernoId = useStore((s) => s.ui.cuadernoId)
  const historial = useStore((s) => s.biblioteca.meta.historialCuestionarios) ?? HISTORIAL_VACIO
  const seleccion = useMemo(() => (caraInicial ? '' : textoSeleccionado(editorDestino())), [caraInicial])
  const [caraFija, setCaraFija] = useState(caraInicial)
  const caraActiva = caraFija ?? caraDestino()

  const [pestana, setPestana] = useState<Pestana>('nuevo')
  const [alcance, setAlcance] = useState<Alcance>(alcanceInicial === 'hoy' ? 'hoy' : seleccion ? 'seleccion' : caraInicial ? 'cara' : 'cuaderno')
  const [enfoque, setEnfoque] = useState<Enfoque>('material')
  const [tema, setTema] = useState('')
  const [cantidad, setCantidad] = useState(10)
  const [tipos, setTipos] = useState<TipoPregunta[]>(TIPOS_DEFECTO)
  const [lenguajes, setLenguajes] = useState<string[]>(['excel', 'sql'])
  const [dificultad, setDificultad] = useState<Dificultad>('progresiva')
  const [minutos, setMinutos] = useState(0)
  const [priorizar, setPriorizar] = useState(true)
  const [prov, setProv] = useState<ProveedorIA>('claude')
  const [directo, setDirecto] = useState(true)
  const [pegado, setPegado] = useState('')
  const [instruccionCopiada, setInstruccionCopiada] = useState<{ texto: string; mapa: Record<string, string>; titulo: string; alcance: string } | null>(null)
  const [pidiendo, setPidiendo] = useState<'' | 'crear' | 'corregir'>('')
  const [error, setError] = useState('')
  const [aviso, setAviso] = useState('')
  const [curso, setCurso] = useState<EnCurso | null>(null)
  const [guardado, setGuardado] = useState<EnCurso | null>(null)
  const [segundos, setSegundos] = useState(0)
  const [confirmarEntrega, setConfirmarEntrega] = useState(false)
  const inicioRef = useRef(Date.now())

  useEffect(() => {
    void leerAjustesIA().then((a) => {
      setProv(a.proveedor)
      setDirecto(puedePedir(a, a.proveedor))
    })
    void leerClave<EnCurso>(CLAVE_EN_CURSO).then((g) => {
      if (g && Array.isArray(g.preguntas) && g.preguntas.length && !g.entregado) setGuardado(g)
    })
  }, [])
  useEffect(() => {
    void leerAjustesIA().then((a) => setDirecto(puedePedir(a, prov)))
  }, [prov])

  /* ------------------------------------------------ caras del alcance */
  const caraIds = useMemo((): string[] => {
    const c = caraActiva ? b.caras[caraActiva] : undefined
    switch (alcance) {
      case 'seleccion':
      case 'cara':
        return c ? [c.id] : []
      case 'hoja':
        return c ? (b.hojas[c.hojaId]?.caraIds ?? []) : []
      case 'hoy': {
        const hoy = new Date()
        hoy.setHours(0, 0, 0, 0)
        return Object.values(b.caras)
          .filter((x) => x.actualizado >= hoy.getTime())
          .map((x) => x.id)
      }
      case 'ninguno':
        return []
      default: {
        const base = cuadernoId ?? (c ? b.hojas[c.hojaId]?.cuadernoId : undefined)
        if (!base && alcance !== 'global') return []
        const cids = alcance === 'global' ? b.tomoIds.flatMap((t) => b.tomos[t]?.libroIds.flatMap((l) => b.libros[l]?.cuadernoIds ?? []) ?? []) : cuadernosEnAlcance(b, base!, alcance)
        return cids.flatMap((cid) => carasDeCuaderno(b, cid).map((x) => x.id))
      }
    }
  }, [alcance, b, caraActiva, cuadernoId])

  const nombreAlcance = (): string => {
    const c = caraActiva ? b.caras[caraActiva] : undefined
    const hoja = c ? b.hojas[c.hojaId] : undefined
    const cu = hoja ? b.cuadernos[hoja.cuadernoId] : cuadernoId ? b.cuadernos[cuadernoId] : undefined
    const li = cu ? b.libros[cu.libroId] : undefined
    const to = li ? b.tomos[li.tomoId] : undefined
    const n = c ? numeracion(b, c.id) : undefined
    switch (alcance) {
      case 'seleccion':
        return `Selección en Hoja ${n?.hoja} · ${c?.titulo} («${cu?.titulo ?? ''}»)`
      case 'cara':
        return `Hoja ${n?.hoja} · ${c?.titulo} («${cu?.titulo ?? ''}»)`
      case 'hoja':
        return `Hoja ${n?.hoja} de «${cu?.titulo ?? ''}»`
      case 'cuaderno':
        return `Cuaderno «${cu?.titulo ?? ''}»`
      case 'libro':
        return `Libro «${li?.titulo ?? ''}»`
      case 'tomo':
        return `Tomo «${to?.titulo ?? ''}»`
      case 'global':
        return 'Toda la biblioteca'
      case 'hoy':
        return `Lo editado hoy (${caraIds.length} caras)`
      default:
        return ''
    }
  }

  /* ------------------------------------------------ tiempo */
  const enRespuesta = !!curso && !curso.entregado
  useEffect(() => {
    if (!enRespuesta) return
    inicioRef.current = Date.now()
    setSegundos(curso!.usados)
    const t = setInterval(() => setSegundos(curso!.usados + (Date.now() - inicioRef.current) / 1000), 1000)
    return () => clearInterval(t)
    // solo al empezar o reanudar
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enRespuesta, curso?.id])
  const restante = curso?.limiteMin ? curso.limiteMin * 60 - segundos : null
  useEffect(() => {
    if (enRespuesta && restante !== null && restante <= 0) void entregar(true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [restante !== null && restante <= 0, enRespuesta])

  /* ------------------------------------------------ guardar lo que va respondiendo */
  // se guarda en este equipo un momento después de cada respuesta (no en cada letra)
  const espera = useRef<ReturnType<typeof setTimeout> | null>(null)
  const guardarCurso = (c: EnCurso | null) => {
    setCurso(c)
    if (espera.current) clearTimeout(espera.current)
    espera.current = setTimeout(() => {
      espera.current = null
      void escribirClave(CLAVE_EN_CURSO, c ? { ...c, usados: c.entregado ? c.usados : c.usados + (Date.now() - inicioRef.current) / 1000 } : null)
    }, 400)
  }
  const guardarYa = (c: EnCurso | null) => {
    if (espera.current) clearTimeout(espera.current)
    espera.current = null
    setCurso(c)
    void escribirClave(CLAVE_EN_CURSO, c)
  }
  const cerrar = () => {
    if (espera.current) clearTimeout(espera.current)
    if (curso && !curso.entregado) {
      void escribirClave(CLAVE_EN_CURSO, { ...curso, usados: curso.usados + (Date.now() - inicioRef.current) / 1000 })
      getStore().avisar('Tu cuestionario quedó guardado. Ábrelo de nuevo para seguir (el tiempo se detuvo).', 'info')
    }
    getStore().cerrarDialogo()
  }

  const empezar = (preguntas: Pregunta[], titulo: string, alc: string, limiteMin = minutos) => {
    const respuestas: Record<string, RespuestaAlumno> = {}
    for (const p of preguntas) if (p.tipo === 'ordenar' && p.orden) respuestas[p.id] = { orden: desordenar(p.orden) }
    inicioRef.current = Date.now()
    setConfirmarEntrega(false)
    setError('')
    guardarCurso({ id: uid('cu'), titulo, alcance: alc, preguntas, respuestas, usados: 0, limiteMin })
    setGuardado(null)
  }

  /* ------------------------------------------------ crear */
  const preparar = () => {
    const prioridad = priorizar ? pesoFallos(historial) : undefined
    const sel = alcance === 'seleccion' && caraActiva ? { caraId: caraActiva, texto: seleccion } : undefined
    const material = enfoque === 'tema' && alcance === 'ninguno' ? { texto: '', mapa: {}, usadas: 0, total: 0 } : materialDeCaras(b, getStore().contenidos, caraIds, { prioridad, seleccion: sel })
    const alc = enfoque === 'tema' ? `Tema: ${tema.trim()}${material.usadas ? ` + ${nombreAlcance()}` : ''}` : nombreAlcance()
    const titulo = `${ENFOQUES.find((e) => e.id === enfoque)?.nombre} · ${alc}`
    const texto = instruccionCuestionario(material.texto, { cantidad, tipos, dificultad, enfoque, tema, lenguajes })
    return { texto, material, titulo, alc }
  }
  const puedeCrear = tipos.length > 0 && (enfoque === 'tema' ? !!tema.trim() : caraIds.length > 0 && (alcance !== 'seleccion' || !!seleccion.trim()))

  const crear = async () => {
    const x = preparar()
    if (enfoque !== 'tema' && !x.material.usadas) return setError('Las caras elegidas no tienen texto todavía. Escribe algo o elige otro alcance.')
    setPidiendo('crear')
    setError('')
    setAviso('')
    try {
      const resp = await pedirIA(x.texto, { proveedor: prov, esfuerzo: 'medium' })
      usarRespuesta(resp, x.material.mapa, x.titulo, x.alc, x.material.usadas < x.material.total ? x.material : undefined)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setPidiendo('')
    }
  }
  const usarRespuesta = (resp: string, mapa: Record<string, string>, titulo: string, alc: string, muestra?: { usadas: number; total: number }) => {
    const { preguntas, descartadas } = parsearCuestionario(resp, mapa)
    if (!preguntas.length) {
      setError('La IA no devolvió preguntas que se puedan usar. Prueba otra vez (a veces responde con otro formato).')
      return
    }
    const notas = [
      preguntas.length < cantidad ? `La IA hizo ${preguntas.length} de ${cantidad} preguntas.` : '',
      descartadas ? `Se quitaron ${descartadas} que venían incompletas o repetidas.` : '',
      muestra ? `Tu alcance tiene ${muestra.total} caras con texto: entraron ${muestra.usadas} (las que más fallas y otras al azar; el próximo cuestionario toma otras).` : '',
    ].filter(Boolean)
    setAviso(notas.join(' '))
    empezar(preguntas, titulo, alc)
  }
  const copiarInstruccion = async () => {
    const x = preparar()
    const ok = await copiarAlPortapapeles(x.texto)
    setInstruccionCopiada({ texto: x.texto, mapa: x.material.mapa, titulo: x.titulo, alcance: x.alc })
    getStore().avisar(ok ? `Instrucción copiada. Pégala en ${datosProveedor(prov).nombre} y pega aquí su respuesta.` : 'No se pudo copiar', ok ? 'info' : 'error')
  }

  /* ------------------------------------------------ responder */
  const responder = (id: string, r: RespuestaAlumno) => {
    if (!curso || curso.entregado) return
    setConfirmarEntrega(false)
    guardarCurso({ ...curso, respuestas: { ...curso.respuestas, [id]: r }, usados: curso.usados, limiteMin: curso.limiteMin })
  }
  const faltan = curso ? curso.preguntas.filter((p) => !respondida(p, curso.respuestas[p.id])).length : 0

  const entregar = async (porTiempo = false) => {
    if (!curso || curso.entregado) return
    if (faltan && !porTiempo && !confirmarEntrega) return setConfirmarEntrega(true)
    const usados = curso.usados + (Date.now() - inicioRef.current) / 1000
    const correcciones: Record<string, Correccion> = {}
    for (const p of curso.preguntas) {
      const c = corregirLocal(p, curso.respuestas[p.id])
      if (c) correcciones[p.id] = c
    }
    const entregado: EnCurso = { ...curso, usados, correcciones, entregado: true }
    guardarYa(entregado)
    if (porTiempo) getStore().avisar('Se acabó el tiempo: el cuestionario se entregó solo.', 'info')
    const pendientes = curso.preguntas.filter((p) => !correcciones[p.id])
    if (pendientes.length && directo) await corregirConIA(entregado, pendientes)
    else guardarResultado(entregado)
  }

  const porCorregir = (c: EnCurso, pendientes: Pregunta[]) =>
    pendientes.map((p) => {
      const respuesta = textoRespuesta(p, c.respuestas[p.id])
      const v = p.tipo === 'codigo' && p.lenguaje ? verificarCodigo(p.lenguaje, respuesta) : undefined
      return { pregunta: p, respuesta, verificador: v?.diagnosticos.filter((d) => d.severidad === 'error').map((d) => d.que) }
    })

  const corregirConIA = async (c: EnCurso, pendientes: Pregunta[]) => {
    setPidiendo('corregir')
    setError('')
    let nuevas: Record<string, Correccion> = {}
    try {
      nuevas = parsearCorreccion(await pedirIA(instruccionCorreccion(porCorregir(c, pendientes)), { proveedor: prov, esfuerzo: 'low' }))
      const sin = pendientes.filter((p) => !nuevas[p.id]).length
      if (sin) setError(`La IA no corrigió ${sin} respuesta${sin > 1 ? 's' : ''}: califícalas tú con los botones (mira la respuesta modelo).`)
    } catch (e) {
      setError(`${e instanceof Error ? e.message : String(e)} Puedes calificarte tú con los botones, o volver a pedir la corrección.`)
    } finally {
      setPidiendo('')
    }
    const listo = { ...c, correcciones: { ...c.correcciones, ...nuevas } }
    guardarYa(listo)
    guardarResultado(listo)
  }

  const calificarYo = (id: string, puntaje: number) => {
    if (!curso) return
    const listo = { ...curso, correcciones: { ...curso.correcciones, [id]: { ...curso.correcciones?.[id], puntaje, por: 'tu' as const } } }
    guardarYa(listo)
    guardarResultado(listo)
  }

  const guardarResultado = (c: EnCurso) => {
    const r = armarResultado({ id: c.id, fecha: Date.now(), titulo: c.titulo, alcance: c.alcance, segundos: c.usados, limiteMin: c.limiteMin || undefined, preguntas: c.preguntas, respuestas: c.respuestas, correcciones: c.correcciones ?? {} })
    const previo = getStore().biblioteca.meta.historialCuestionarios?.find((x) => x.id === c.id)
    getStore().setMeta({ historialCuestionarios: agregarAlHistorial(getStore().biblioteca.meta.historialCuestionarios, previo ? { ...r, fecha: previo.fecha } : r) })
  }

  const pasarARepaso = async () => {
    if (!curso?.correcciones) return
    const falladas = curso.preguntas.filter((p) => (curso.correcciones?.[p.id]?.puntaje ?? 0) < 1)
    if (!falladas.length) return
    const [propias, estados] = await Promise.all([leerPropias(), leerEstados()])
    const nuevas = [...propias]
    const e: Record<string, EstadoTarjeta> = { ...estados }
    const proxima = mananaTemprano()
    for (const p of falladas) {
      const frente = p.opciones && p.tipo !== 'vf' ? `${p.enunciado}\n${p.opciones.map((o, i) => `${LETRAS[i]}) ${o}`).join('\n')}` : p.enunciado
      const dorso = [textoCorrecto(p), p.explicacion, curso.correcciones?.[p.id]?.comentario].filter(Boolean).join('\n\n')
      let t = nuevas.find((x) => x.frente === frente)
      if (!t) {
        t = { id: uid('tarj'), origen: 'propia', frente, dorso, caraId: p.caraId }
        nuevas.push(t)
      }
      e[t.id] = { caja: 1, vistas: estados[t.id]?.vistas ?? 0, proxima }
    }
    await guardarPropias(nuevas)
    await guardarEstados(e)
    const listo = { ...curso, pasadasARepaso: true }
    guardarYa(listo)
    getStore().avisar(`${falladas.length} pregunta${falladas.length > 1 ? 's' : ''} pasaron a Repaso para mañana.`)
  }

  const repetirFalladas = () => {
    if (!curso?.correcciones) return
    const falladas = curso.preguntas.filter((p) => (curso.correcciones?.[p.id]?.puntaje ?? 0) < 1).map((p, i) => ({ ...p, id: `q${i + 1}` }))
    if (falladas.length) empezar(falladas, `Repetir lo fallado · ${curso.alcance}`, curso.alcance, curso.limiteMin)
  }
  const nuevo = () => {
    guardarYa(null)
    setAviso('')
    setError('')
    setPestana('nuevo')
  }
  const irA = (caraId: string, texto?: string) => {
    if (!getStore().biblioteca.caras[caraId]) return getStore().avisar('Esa cara ya no existe.', 'info')
    cerrar()
    getStore().irA(caraId, texto ? { texto: texto.slice(0, 60) } : undefined)
  }
  const etiquetaCara = (id?: string) => {
    if (!id || !b.caras[id]) return ''
    const n = numeracion(b, id)
    const hoja = b.hojas[b.caras[id].hojaId]
    return `Hoja ${n.hoja} · ${b.caras[id].titulo} · ${b.cuadernos[hoja?.cuadernoId ?? '']?.titulo ?? ''}`
  }

  /* ------------------------------------------------ pantallas */
  const titulo = curso ? (curso.entregado ? 'Resultado del cuestionario' : 'Cuestionario') : 'Cuestionario con IA'
  const pie = (
    <>
      {curso && !curso.entregado && (
        <>
          <span className="cv-ayuda">
            Respondidas {curso.preguntas.length - faltan} de {curso.preguntas.length}
          </span>
          <span className="cv-espaciador" />
          {confirmarEntrega && <span className="cv-aviso-linea">Te faltan {faltan}. ¿Entregar igual?</span>}
          <button className="btn primario" onClick={() => void entregar()} disabled={!!pidiendo}>
            <Check size={14} /> {confirmarEntrega ? 'Sí, entregar' : 'Entregar'}
          </button>
        </>
      )}
      {curso?.entregado && (
        <>
          <button className="btn" onClick={nuevo}>
            <Sparkles size={14} /> Nuevo cuestionario
          </button>
          <span className="cv-espaciador" />
          <button className="btn" onClick={cerrar}>
            Cerrar
          </button>
        </>
      )}
      {!curso && (
        <>
          <span className="cv-espaciador" />
          <button className="btn" onClick={cerrar}>
            Cerrar
          </button>
        </>
      )}
    </>
  )

  return (
    <Modal titulo={titulo} icono={<ClipboardCheck size={18} />} ancho={860} pie={pie} onCerrar={cerrar}>
      {!curso && (
        <div className="cv-pestanas" role="tablist">
          {(
            [
              ['nuevo', 'Nuevo', <Sparkles size={14} key="n" />],
              ['historial', `Historial (${historial.length})`, <History size={14} key="h" />],
              ['tablero', 'Qué domino', <BarChart3 size={14} key="t" />],
            ] as const
          ).map(([id, nombre, ic]) => (
            <button key={id} role="tab" aria-selected={pestana === id} className={pestana === id ? 'on' : ''} onClick={() => setPestana(id)}>
              {ic} {nombre}
            </button>
          ))}
        </div>
      )}

      {!curso && pestana === 'nuevo' && (
        <>
          {guardado && (
            <div className="cv-cuest-guardado">
              <span>
                Tienes un cuestionario sin entregar: <strong>{guardado.titulo}</strong> ({guardado.preguntas.length} preguntas, {duracion(guardado.usados)} usados).
              </span>
              <button
                className="btn primario"
                onClick={() => {
                  inicioRef.current = Date.now()
                  setCurso(guardado)
                  setGuardado(null)
                }}
              >
                Seguir
              </button>
              <button
                className="btn"
                onClick={() => {
                  void escribirClave(CLAVE_EN_CURSO, null)
                  setGuardado(null)
                }}
              >
                Descartar
              </button>
            </div>
          )}
          <div className="cv-fila-campos">
            <Campo etiqueta="Tipo de práctica" id="cu-enf">
              <select id="cu-enf" value={enfoque} onChange={(e) => {
                const v = e.target.value as Enfoque
                setEnfoque(v)
                if (v === 'tema' && alcance !== 'ninguno') setAlcance('ninguno')
                if (v !== 'tema' && alcance === 'ninguno') setAlcance('cuaderno')
                if (v === 'herramientas' && !tipos.includes('codigo')) setTipos([...tipos, 'codigo'])
              }}>
                {ENFOQUES.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.nombre}
                  </option>
                ))}
              </select>
            </Campo>
            <Campo etiqueta="De dónde salen las preguntas" id="cu-alc">
              <select id="cu-alc" value={alcance} onChange={(e) => setAlcance(e.target.value as Alcance)}>
                {enfoque === 'tema' && <option value="ninguno">Solo el tema (sin mis caras)</option>}
                <option value="seleccion" disabled={!seleccion}>
                  Lo seleccionado{seleccion ? ` (${seleccion.length} letras)` : ' (no hay selección)'}
                </option>
                <option value="cara" disabled={!caraActiva}>Esta cara</option>
                <option value="hoja" disabled={!caraActiva}>Esta hoja (sus caras)</option>
                <option value="cuaderno">Este cuaderno</option>
                <option value="libro">Todo el libro</option>
                <option value="tomo">Todo el tomo</option>
                <option value="global">Toda la biblioteca</option>
                <option value="hoy">Lo que edité hoy</option>
              </select>
            </Campo>
          </div>
          <p className="cv-ayuda">
            {ENFOQUES.find((e) => e.id === enfoque)?.detalle}
            {alcance !== 'ninguno' && ` · ${caraIds.length} cara${caraIds.length === 1 ? '' : 's'} en el alcance.`}
          </p>
          <Campo etiqueta={enfoque === 'tema' ? 'Tema (obligatorio)' : 'Indicaciones (opcional)'} id="cu-tema">
            <input
              id="cu-tema"
              value={tema}
              maxLength={400}
              onChange={(e) => setTema(e.target.value)}
              placeholder={enfoque === 'tema' ? 'Ej.: examen de certificación Oracle HCM Absence Management' : 'Ej.: enfócate en plazos y fórmulas; casos de construcción civil'}
            />
          </Campo>
          <div className="cv-fila-campos">
            <Campo etiqueta="Preguntas" id="cu-n">
              <input id="cu-n" type="number" min={3} max={40} value={cantidad} onChange={(e) => setCantidad(Math.max(3, Math.min(40, Math.round(Number(e.target.value) || 10))))} />
            </Campo>
            <Campo etiqueta="Dificultad" id="cu-dif">
              <select id="cu-dif" value={dificultad} onChange={(e) => setDificultad(e.target.value as Dificultad)}>
                {DIFICULTADES.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.nombre}
                  </option>
                ))}
              </select>
            </Campo>
            <Campo etiqueta="Tiempo (simulacro)" id="cu-min">
              <select id="cu-min" value={minutos} onChange={(e) => setMinutos(Number(e.target.value))}>
                <option value={0}>Sin límite</option>
                {[5, 10, 15, 20, 30, 45, 60, 90, 120].map((m) => (
                  <option key={m} value={m}>
                    {m} minutos
                  </option>
                ))}
              </select>
            </Campo>
          </div>
          <fieldset className="cv-cuest-tipos">
            <legend>Tipos de pregunta</legend>
            {TIPOS_PREGUNTA.map((t) => (
              <label key={t.id} title={t.detalle}>
                <input type="checkbox" checked={tipos.includes(t.id)} onChange={(e) => setTipos(e.target.checked ? [...tipos, t.id] : tipos.filter((x) => x !== t.id))} /> {t.nombre}
              </label>
            ))}
          </fieldset>
          {tipos.includes('codigo') && (
            <fieldset className="cv-cuest-tipos">
              <legend>Ejercicios de</legend>
              {LENGUAJES_EJERCICIO.map((l) => (
                <label key={l.id}>
                  <input type="checkbox" checked={lenguajes.includes(l.id)} onChange={(e) => setLenguajes(e.target.checked ? [...lenguajes, l.id] : lenguajes.filter((x) => x !== l.id))} /> {l.nombre}
                </label>
              ))}
            </fieldset>
          )}
          {alcance !== 'ninguno' && alcance !== 'seleccion' && alcance !== 'cara' && (
            <label className="cv-check">
              <input type="checkbox" checked={priorizar} onChange={(e) => setPriorizar(e.target.checked)} /> Si no cabe todo, priorizar las caras donde más fallo
            </label>
          )}
          {error && <p className="cv-aviso">{error}</p>}
          <div className="cv-fila-botones">
            <label className="cv-elegir-ia">
              IA:{' '}
              <select value={prov} onChange={(e) => setProv(e.target.value as ProveedorIA)} aria-label="IA que arma el cuestionario">
                {PROVEEDORES.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.nombre}
                  </option>
                ))}
              </select>
            </label>
            {directo ? (
              <button className="btn primario" disabled={!puedeCrear || !!pidiendo} onClick={() => void crear()}>
                <Sparkles size={14} /> {pidiendo === 'crear' ? `Armando el cuestionario con ${datosProveedor(prov).nombre}…` : 'Crear cuestionario'}
              </button>
            ) : (
              <>
                <button className="btn primario" disabled={!puedeCrear} onClick={() => void copiarInstruccion()}>
                  <Copy size={14} /> 1. Copiar instrucción
                </button>
                <a className="btn" href={datosProveedor(prov).abrir} target="_blank" rel="noreferrer">
                  <ExternalLink size={14} /> 2. Abrir {datosProveedor(prov).nombre}
                </a>
              </>
            )}
          </div>
          {!directo && (
            <>
              <Campo etiqueta="3. Pega aquí la respuesta de la IA" id="cu-pegar">
                <textarea id="cu-pegar" className="cv-area-texto" rows={4} value={pegado} onChange={(e) => setPegado(e.target.value)} placeholder='{"preguntas":[ … ]}' />
              </Campo>
              <div className="cv-fila-botones">
                <button className="btn primario" disabled={!pegado.trim() || !instruccionCopiada} onClick={() => instruccionCopiada && usarRespuesta(pegado, instruccionCopiada.mapa, instruccionCopiada.titulo, instruccionCopiada.alcance)}>
                  Empezar con esta respuesta
                </button>
              </div>
            </>
          )}
          {pidiendo === 'crear' && <p className="cv-ayuda">Esto puede tardar hasta un minuto. No cierres la ventana.</p>}
        </>
      )}

      {!curso && pestana === 'historial' && <HistorialCuestionarios historial={historial} etiquetaCara={etiquetaCara} irA={irA} />}
      {!curso && pestana === 'tablero' && (
        <TableroDominio
          etiquetaCara={etiquetaCara}
          irA={irA}
          practicar={(id) => {
            setCaraFija(id)
            setAlcance('cara')
            setEnfoque('material')
            setPestana('nuevo')
          }}
        />
      )}

      {curso && (
        <>
          {aviso && !curso.entregado && <p className="cv-ayuda">{aviso}</p>}
          {!curso.entregado && (
            <div className={`cv-cuest-reloj ${restante !== null && restante < 60 ? 'urgente' : ''}`} aria-live="off">
              <Timer size={14} /> {restante !== null ? `Quedan ${duracion(restante)}` : `Llevas ${duracion(segundos)}`}
              {curso.limiteMin ? <span className="cv-ayuda"> · simulacro de {curso.limiteMin} min (se entrega solo al terminar el tiempo)</span> : null}
            </div>
          )}
          {curso.entregado && <ResumenNota curso={curso} />}
          {curso.entregado && pidiendo === 'corregir' && <p className="cv-ayuda">La IA está corrigiendo tus respuestas escritas…</p>}
          {error && curso.entregado && <p className="cv-aviso">{error}</p>}
          {curso.entregado && (
            <div className="cv-fila-botones">
              {Object.values(curso.correcciones ?? {}).some((c) => (c.puntaje ?? 0) < 1) || curso.preguntas.some((p) => !curso.correcciones?.[p.id]) ? (
                <>
                  <button className="btn primario" disabled={curso.pasadasARepaso} onClick={() => void pasarARepaso()}>
                    <GraduationCap size={14} /> {curso.pasadasARepaso ? 'Ya están en Repaso para mañana' : 'Pasar lo fallado a Repaso (mañana)'}
                  </button>
                  <button className="btn" onClick={repetirFalladas}>
                    <RotateCcw size={14} /> Repetir solo lo fallado
                  </button>
                </>
              ) : (
                <span className="cv-ayuda">¡Todo bien! Sube la dificultad o amplía el alcance en el próximo.</span>
              )}
              {directo && curso.preguntas.some((p) => !curso.correcciones?.[p.id]) && !pidiendo && (
                <button className="btn" onClick={() => void corregirConIA(curso, curso.preguntas.filter((p) => !curso.correcciones?.[p.id]))}>
                  <Sparkles size={14} /> Pedir de nuevo la corrección
                </button>
              )}
              {!directo && curso.preguntas.some((p) => !curso.correcciones?.[p.id]) && (
                <button className="btn" onClick={async () => getStore().avisar((await copiarAlPortapapeles(instruccionCorreccion(porCorregir(curso, curso.preguntas.filter((p) => !curso.correcciones?.[p.id]))))) ? 'Instrucción de corrección copiada: pégala en la IA y pega aquí su respuesta.' : 'No se pudo copiar')}>
                  <Copy size={14} /> Copiar instrucción de corrección
                </button>
              )}
            </div>
          )}
          {curso.entregado && !directo && curso.preguntas.some((p) => !curso.correcciones?.[p.id]) && (
            <PegarCorreccion
              alPegar={(t) => {
                const nuevas = parsearCorreccion(t)
                if (!Object.keys(nuevas).length) return setError('No encontré correcciones en lo que pegaste.')
                const listo = { ...curso, correcciones: { ...curso.correcciones, ...nuevas } }
                guardarYa(listo)
                guardarResultado(listo)
              }}
            />
          )}
          <ol className="cv-cuest-lista">
            {curso.preguntas.map((p, i) => (
              <PreguntaVista
                key={p.id}
                n={i + 1}
                total={curso.preguntas.length}
                p={p}
                r={curso.respuestas[p.id]}
                alResponder={(r) => responder(p.id, r)}
                correccion={curso.entregado ? curso.correcciones?.[p.id] : undefined}
                entregado={!!curso.entregado}
                corrigiendo={pidiendo === 'corregir'}
                calificarYo={(x) => calificarYo(p.id, x)}
                cara={etiquetaCara(p.caraId)}
                irA={() => p.caraId && irA(p.caraId, p.enunciado)}
              />
            ))}
          </ol>
          {curso.entregado && <CarasParaRepasar curso={curso} etiquetaCara={etiquetaCara} irA={irA} />}
        </>
      )}
    </Modal>
  )
}

/* ------------------------------------------------------------------ piezas */

function ResumenNota({ curso }: { curso: EnCurso }) {
  const n = nota(
    curso.preguntas.map((p) => curso.correcciones?.[p.id]),
    curso.preguntas.length,
  )
  const pendientes = curso.preguntas.filter((p) => !curso.correcciones?.[p.id]).length
  return (
    <div className={`cv-cuest-nota ${n.sobre20 >= 14 ? 'bien' : n.sobre20 >= 11 ? 'medio' : 'mal'}`}>
      <div className="cv-cuest-nota-grande">
        {n.sobre20.toLocaleString('es-PE')} <small>/ 20</small>
      </div>
      <div>
        <div>
          {n.porcentaje} % · {n.puntos.toLocaleString('es-PE')} de {curso.preguntas.length} puntos · {duracion(curso.usados)}
          {curso.limiteMin ? ` de ${curso.limiteMin} min` : ''}
        </div>
        <div className="cv-ayuda">{curso.alcance}</div>
        {pendientes > 0 && <div className="cv-aviso-linea">Faltan {pendientes} por corregir: la nota sube cuando se corrijan.</div>}
      </div>
    </div>
  )
}

function PreguntaVista(props: {
  n: number
  total: number
  p: Pregunta
  r: RespuestaAlumno | undefined
  alResponder: (r: RespuestaAlumno) => void
  correccion?: Correccion
  entregado: boolean
  corrigiendo: boolean
  calificarYo: (x: number) => void
  cara: string
  irA: () => void
}) {
  const { n, total, p, r, alResponder, correccion, entregado } = props
  const nombreTipo = p.tipo === 'codigo' ? `Ejercicio de ${LENGUAJES_EJERCICIO.find((l) => l.id === p.lenguaje)?.nombre ?? 'código'}` : (TIPOS_PREGUNTA.find((t) => t.id === p.tipo)?.nombre ?? p.tipo)
  const nivel = p.nivel ? ` · ${DIFICULTADES.find((d) => d.id === p.nivel)?.nombre ?? p.nivel}` : ''
  const id = `cu-${p.id}`
  const defs = useMemo(() => (p.pares ? mezclar(p.pares.map((_, i) => i), azarCon(p.enunciado)) : []), [p.pares, p.enunciado])
  const verif = useMemo(() => (p.tipo === 'codigo' && p.lenguaje && r?.texto ? verificarCodigo(p.lenguaje, r.texto) : null), [p.tipo, p.lenguaje, r?.texto])
  const estado = entregado ? claseNota(correccion?.puntaje) : ''
  return (
    <li className={`cv-cuest-preg ${estado}`} aria-labelledby={`${id}-e`}>
      <div className="cv-cuest-meta">
        <span>
          {n} de {total} · {nombreTipo}
          {nivel}
        </span>
        {entregado && (
          <span className={`cv-cuest-marca ${estado}`} title={correccion?.puntaje === undefined ? 'Falta corregir' : `${Math.round((correccion.puntaje ?? 0) * 100)} %`}>
            {icono(correccion?.puntaje)} {correccion?.puntaje !== undefined && correccion.puntaje !== null ? `${correccion.puntaje.toLocaleString('es-PE')} pt` : ''}
          </span>
        )}
      </div>
      <div className="cv-cuest-enunciado" id={`${id}-e`}>
        {p.enunciado}
      </div>
      {(p.tipo === 'unica' || p.tipo === 'vf' || p.tipo === 'varias') && (
        <div className="cv-cuest-opciones" role={p.tipo === 'varias' ? 'group' : 'radiogroup'} aria-labelledby={`${id}-e`}>
          {p.opciones!.map((o, i) => {
            const marcada = !!r?.elegidas?.includes(i)
            const correcta = p.correctas!.includes(i)
            return (
              <label key={i} className={entregado ? (correcta ? (marcada || p.tipo !== 'varias' ? 'correcta' : 'faltante') : marcada ? 'incorrecta' : '') : marcada ? 'marcada' : ''} title={entregado && correcta && !marcada && p.tipo === 'varias' ? 'Era correcta y no la marcaste' : undefined}>
                <input
                  type={p.tipo === 'varias' ? 'checkbox' : 'radio'}
                  name={id}
                  checked={marcada}
                  disabled={entregado}
                  onChange={(e) => {
                    if (p.tipo !== 'varias') return alResponder({ elegidas: [i] })
                    const ya = r?.elegidas ?? []
                    alResponder({ elegidas: e.target.checked ? [...ya, i].sort((a, z) => a - z) : ya.filter((x) => x !== i) })
                  }}
                />
                <span>
                  {p.tipo !== 'vf' && <b>{LETRAS[i]}) </b>}
                  {o}
                </span>
              </label>
            )
          })}
        </div>
      )}
      {(p.tipo === 'corta' || p.tipo === 'completar') && (
        <input className="cv-cuest-texto" aria-label="Tu respuesta" value={r?.texto ?? ''} disabled={entregado} maxLength={1000} onChange={(e) => alResponder({ texto: e.target.value })} placeholder="Tu respuesta" />
      )}
      {p.tipo === 'larga' && (
        <textarea className="cv-area-texto" aria-label="Tu respuesta" rows={5} value={r?.texto ?? ''} disabled={entregado} maxLength={6000} onChange={(e) => alResponder({ texto: e.target.value })} placeholder="Explícalo con tus palabras" />
      )}
      {p.tipo === 'codigo' && (
        <>
          <textarea className="cv-area-texto cv-mono" aria-label="Tu código o fórmula" rows={5} spellCheck={false} value={r?.texto ?? ''} disabled={entregado} maxLength={8000} onChange={(e) => alResponder({ texto: e.target.value })} placeholder={p.lenguaje === 'excel' ? '=SI(…)' : 'Escribe tu solución'} />
          {verif && verif.diagnosticos.length > 0 && !entregado && (
            <ul className="cv-cuest-verif">
              {verif.diagnosticos.slice(0, 4).map((d, i) => (
                <li key={i} className={d.severidad}>
                  {d.que} {d.hacer && <span className="cv-ayuda">· {d.hacer}</span>}
                </li>
              ))}
            </ul>
          )}
          {verif && !verif.diagnosticos.length && !entregado && <p className="cv-ayuda">El verificador no ve errores de escritura (no ejecuta el código).</p>}
        </>
      )}
      {p.tipo === 'ordenar' && (
        <ol className="cv-cuest-ordenar">
          {(r?.orden ?? p.orden!).map((x, i, lista) => (
            <li key={x} className={entregado ? (p.orden![i] === x ? 'correcta' : 'incorrecta') : ''}>
              <span>{x}</span>
              {!entregado && (
                <span className="cv-cuest-flechas">
                  <button
                    className="btn-icono"
                    aria-label={`Subir «${x}»`}
                    disabled={i === 0}
                    onClick={() => {
                      const a = [...lista]
                      ;[a[i - 1], a[i]] = [a[i], a[i - 1]]
                      alResponder({ orden: a })
                    }}
                  >
                    <ArrowUp size={14} />
                  </button>
                  <button
                    className="btn-icono"
                    aria-label={`Bajar «${x}»`}
                    disabled={i === lista.length - 1}
                    onClick={() => {
                      const a = [...lista]
                      ;[a[i + 1], a[i]] = [a[i], a[i + 1]]
                      alResponder({ orden: a })
                    }}
                  >
                    <ArrowDown size={14} />
                  </button>
                </span>
              )}
            </li>
          ))}
        </ol>
      )}
      {p.tipo === 'relacionar' && (
        <div className="cv-cuest-relacionar">
          {p.pares!.map(([a], i) => {
            const elegido = r?.pares?.[i]
            return (
              <label key={i} className={entregado ? (elegido === i ? 'correcta' : 'incorrecta') : ''}>
                <span>{a}</span>
                <select
                  value={elegido ?? ''}
                  disabled={entregado}
                  onChange={(e) => {
                    const v = e.target.value
                    const pares = { ...(r?.pares ?? {}) }
                    if (v === '') delete pares[i]
                    else pares[i] = Number(v)
                    alResponder({ pares })
                  }}
                >
                  <option value="">— elige —</option>
                  {defs.map((j) => (
                    <option key={j} value={j}>
                      {p.pares![j][1]}
                    </option>
                  ))}
                </select>
              </label>
            )
          })}
        </div>
      )}
      {entregado && (
        <div className="cv-cuest-correccion">
          {p.tipo !== 'unica' && p.tipo !== 'vf' && p.tipo !== 'varias' && p.tipo !== 'ordenar' && (
            <div>
              <b>Respuesta esperada:</b> <span className={p.tipo === 'codigo' ? 'cv-mono' : ''}>{textoCorrecto(p)}</span>
            </div>
          )}
          {p.tipo === 'ordenar' && (correccion?.puntaje ?? 0) < 1 && (
            <div>
              <b>Orden correcto:</b> {textoCorrecto(p)}
            </div>
          )}
          {correccion?.comentario && (
            <div>
              <b>{correccion.por === 'ia' ? 'La IA dice:' : 'Nota:'}</b> {correccion.comentario}
            </div>
          )}
          {p.explicacion && (
            <div>
              <b>Por qué:</b> {p.explicacion}
            </div>
          )}
          {!correccion && !props.corrigiendo && (
            <div className="cv-cuest-yo">
              <span>Califícate comparando con la respuesta esperada:</span>
              <button className="btn" onClick={() => props.calificarYo(1)}>
                ✓ Bien
              </button>
              <button className="btn" onClick={() => props.calificarYo(0.5)}>
                ½ A medias
              </button>
              <button className="btn" onClick={() => props.calificarYo(0)}>
                ✗ Mal
              </button>
            </div>
          )}
          {correccion?.por === 'tu' && !CERRADAS.includes(p.tipo) && (
            <div className="cv-cuest-yo">
              <span>Te calificaste:</span>
              {[1, 0.5, 0].map((x) => (
                <button key={x} className={`btn ${correccion.puntaje === x ? 'primario' : ''}`} onClick={() => props.calificarYo(x)}>
                  {x === 1 ? '✓ Bien' : x === 0.5 ? '½ A medias' : '✗ Mal'}
                </button>
              ))}
            </div>
          )}
          {props.cara && (
            <button className="btn-link" onClick={props.irA}>
              Volver a la cara: {props.cara}
            </button>
          )}
        </div>
      )}
    </li>
  )
}

function CarasParaRepasar({ curso, etiquetaCara, irA }: { curso: EnCurso; etiquetaCara: (id?: string) => string; irA: (id: string) => void }) {
  const caras = new Map<string, [number, number]>()
  for (const p of curso.preguntas) {
    if (!p.caraId) continue
    const x = caras.get(p.caraId) ?? [0, 0]
    caras.set(p.caraId, [x[0] + (curso.correcciones?.[p.id]?.puntaje ?? 0), x[1] + 1])
  }
  const flojas = [...caras.entries()].filter(([, [pt, t]]) => pt < t).sort((a, z) => a[1][0] / a[1][1] - z[1][0] / z[1][1])
  if (!flojas.length) return null
  return (
    <div className="cv-cuest-flojas">
      <h3>Caras para volver a estudiar</h3>
      <ul>
        {flojas.map(([id, [pt, t]]) => (
          <li key={id}>
            <span className="cv-cuest-pct">{Math.round((pt / t) * 100)} %</span> {etiquetaCara(id)}{' '}
            <button className="btn-link" onClick={() => irA(id)}>
              Ir
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}

function PegarCorreccion({ alPegar }: { alPegar: (t: string) => void }) {
  const [t, setT] = useState('')
  return (
    <>
      <Campo etiqueta="Pega aquí la corrección que te dio la IA" id="cu-pc">
        <textarea id="cu-pc" className="cv-area-texto" rows={3} value={t} onChange={(e) => setT(e.target.value)} placeholder='{"correcciones":[ … ]}' />
      </Campo>
      <div className="cv-fila-botones">
        <button className="btn" disabled={!t.trim()} onClick={() => alPegar(t)}>
          Usar esta corrección
        </button>
      </div>
    </>
  )
}

function HistorialCuestionarios({ historial, etiquetaCara, irA }: { historial: ResultadoCuestionario[]; etiquetaCara: (id?: string) => string; irA: (id: string, texto?: string) => void }) {
  const [abierto, setAbierto] = useState<string | null>(null)
  const [borrar, setBorrar] = useState<string | null>(null)
  if (!historial.length) return <p className="cv-vacio">Aún no hay cuestionarios entregados. Cuando entregues uno, aquí verás la fecha, la nota y qué fallaste.</p>
  const promedio = historial.slice(0, 10).reduce((s, r) => s + r.nota, 0) / Math.min(10, historial.length)
  return (
    <>
      <p className="cv-ayuda">
        {historial.length} cuestionarios · promedio de los últimos {Math.min(10, historial.length)}: {promedio.toLocaleString('es-PE', { maximumFractionDigits: 1 })} / 20. Los más recientes guardan cada pregunta; los antiguos, la nota y las caras.
      </p>
      <ul className="cv-cuest-historial">
        {historial.map((r) => (
          <li key={r.id}>
            <div className="cv-cuest-hfila">
              <button className="cv-cuest-hboton" aria-expanded={abierto === r.id} onClick={() => setAbierto(abierto === r.id ? null : r.id)}>
                <span className={`cv-cuest-hnota ${r.nota >= 14 ? 'bien' : r.nota >= 11 ? 'medio' : 'mal'}`}>{r.nota.toLocaleString('es-PE')}</span>
                <span>
                  <strong>{r.titulo}</strong>
                  <small>
                    {diaLargo(r.fecha)}, {horaCorta(r.fecha)} · {r.n} preguntas · {duracion(r.segundos)}
                    {r.limiteMin ? ` (simulacro de ${r.limiteMin} min)` : ''}
                  </small>
                </span>
              </button>
              {borrar === r.id ? (
                <>
                  <button
                    className="btn peligro"
                    onClick={() => {
                      getStore().setMeta({ historialCuestionarios: historial.filter((x) => x.id !== r.id) })
                      setBorrar(null)
                    }}
                  >
                    Sí, borrar
                  </button>
                  <button className="btn" onClick={() => setBorrar(null)}>
                    No
                  </button>
                </>
              ) : (
                <button className="btn-icono" aria-label="Borrar del historial" title="Borrar del historial" onClick={() => setBorrar(r.id)}>
                  <Trash2 size={14} />
                </button>
              )}
            </div>
            {abierto === r.id && (
              <div className="cv-cuest-hdetalle">
                {r.detalle ? (
                  <ol>
                    {r.detalle.map((d, i) => (
                      <li key={i} className={claseNota(d.p)}>
                        <span className="cv-cuest-marca">{icono(d.p)}</span> {d.e}
                        {d.p !== null && d.p < 1 && (
                          <div className="cv-ayuda">
                            Tu respuesta: {d.r || '(vacía)'} · Correcta: {d.ok}
                            {d.c ? ` · ${d.c}` : ''}
                          </div>
                        )}
                        {d.cara && etiquetaCara(d.cara) && (
                          <button className="btn-link" onClick={() => irA(d.cara!, d.e)}>
                            {etiquetaCara(d.cara)}
                          </button>
                        )}
                      </li>
                    ))}
                  </ol>
                ) : (
                  <ul>
                    {Object.entries(r.porCara).map(([id, [p, t]]) => (
                      <li key={id}>
                        {Math.round((p / t) * 100)} % en {etiquetaCara(id) || 'una cara que ya no existe'}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </li>
        ))}
      </ul>
    </>
  )
}

function TableroDominio({ etiquetaCara, irA, practicar }: { etiquetaCara: (id?: string) => string; irA: (id: string) => void; practicar: (caraId: string) => void }) {
  const b = useStore((s) => s.biblioteca)
  const historial = useStore((s) => s.biblioteca.meta.historialCuestionarios)
  const [estados, setEstados] = useState<Record<string, EstadoTarjeta>>({})
  const [deTarjetas, setDeTarjetas] = useState<Record<string, string>>({})
  const [abierto, setAbierto] = useState<string | null>(null)
  useEffect(() => {
    void Promise.all([leerEstados(), leerPropias()]).then(([e, p]) => {
      setEstados(e)
      setDeTarjetas(Object.fromEntries(p.filter((t) => t.caraId).map((t) => [t.id, t.caraId!])))
    })
  }, [])
  const tomos = useMemo(() => dominio(b, historial, estados, deTarjetas), [b, historial, estados, deTarjetas])
  if (!tomos.some((t) => t.preguntas || t.tarjetas)) return <p className="cv-vacio">Todavía no hay datos. Haz un cuestionario o repasa tarjetas y aquí verás, tomo por tomo, qué dominas y qué no.</p>
  return (
    <>
      <p className="cv-ayuda">Aciertos en tus cuestionarios y tarjetas de Repaso, por tomo. «Dominadas» = tarjetas que recuerdas a una semana o más (caja 4 o más).</p>
      <table className="cv-cuest-tablero">
        <thead>
          <tr>
            <th>Tomo</th>
            <th>Aciertos</th>
            <th>Preguntas</th>
            <th>Tarjetas dominadas</th>
            <th>Para hoy</th>
          </tr>
        </thead>
        <tbody>
          {tomos.map((t) => (
            <Fragment key={t.tomoId}>
              <tr className={t.caras.length ? 'con-caras' : ''} onClick={() => t.caras.length && setAbierto(abierto === t.tomoId ? null : t.tomoId)}>
                <td>
                  {t.caras.length ? (abierto === t.tomoId ? '▾ ' : '▸ ') : ''}
                  {t.titulo}
                </td>
                <td>
                  {t.porcentaje === null ? (
                    <span className="cv-ayuda">—</span>
                  ) : (
                    <span className="cv-cuest-barra" title={`${t.porcentaje} %`}>
                      <span style={{ width: `${t.porcentaje}%` }} className={t.porcentaje >= 70 ? 'bien' : t.porcentaje >= 55 ? 'medio' : 'mal'} />
                      <em>{t.porcentaje} %</em>
                    </span>
                  )}
                </td>
                <td>{t.preguntas || '—'}</td>
                <td>{t.tarjetas ? `${t.dominadas} de ${t.tarjetas}` : '—'}</td>
                <td>{t.pendientes || '—'}</td>
              </tr>
              {abierto === t.tomoId && (
                <tr className="cv-cuest-tablero-det">
                  <td colSpan={5}>
                    <ul>
                      {t.caras.slice(0, 12).map((c) => (
                        <li key={c.caraId}>
                          <span className="cv-cuest-pct">{Math.round((c.puntos / c.total) * 100)} %</span> {etiquetaCara(c.caraId)} <span className="cv-ayuda">({c.total} preguntas)</span>{' '}
                          <button className="btn-link" onClick={() => irA(c.caraId)}>
                            Ir
                          </button>{' '}
                          <button className="btn-link" onClick={() => practicar(c.caraId)}>
                            <ListChecks size={12} /> Practicar esta cara
                          </button>
                        </li>
                      ))}
                    </ul>
                  </td>
                </tr>
              )}
            </Fragment>
          ))}
        </tbody>
      </table>
    </>
  )
}

