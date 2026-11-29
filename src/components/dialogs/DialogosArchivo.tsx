import { useMemo, useState } from 'react'
import { Download, Upload, Printer, Globe, FileJson, FileText, FileCode2, FileArchive, FileType2, Copy, ExternalLink } from 'lucide-react'
import { Modal, Campo } from './Modal'
import { editorDestino } from './util'
import { getStore, useStore, carasDeCuaderno } from '../../store/useStore'
import { cuadernosEnAlcance, type AlcanceIndice } from '../../lib/indice'
import { htmlDeCuadernos, htmlParaImprimir, markdownDeCuadernos, recortarBiblioteca, respaldoJSON, wordDeCuadernos, zipCompleto } from '../../lib/export/exportar'
import { imprimirHTML } from '../../lib/export/imprimir'
import { copiarAlPortapapeles, descargar, leerComoTexto, nombreSeguro } from '../../lib/archivos'
import { fusionar, htmlAJSON, importarJSON, markdownAHTML, textoAHTML, type ResultadoImport } from '../../lib/import/importar'
import { crearSnapshot, guardarTodo } from '../../lib/storage'
import { guardarAhora } from '../../store/persistencia'

type Formato = 'json' | 'md' | 'html' | 'doc' | 'zip' | 'pdf' | 'sites'

const FORMATOS: { id: Formato; nombre: string; detalle: string; icono: React.ReactNode }[] = [
  { id: 'pdf', nombre: 'PDF / Imprimir', detalle: 'Cada cara con su tamaño, márgenes y número. Elige “Guardar como PDF”.', icono: <Printer size={18} /> },
  { id: 'json', nombre: 'Respaldo JSON', detalle: 'Todo, con metadatos (fechas, autor). Se vuelve a importar sin perder nada.', icono: <FileJson size={18} /> },
  { id: 'zip', nombre: 'ZIP completo', detalle: 'Respaldo JSON + un Markdown y un HTML por cuaderno.', icono: <FileArchive size={18} /> },
  { id: 'html', nombre: 'Página HTML', detalle: 'Un archivo que se abre en cualquier navegador.', icono: <FileCode2 size={18} /> },
  { id: 'sites', nombre: 'Google Sites', detalle: 'Copia el código para pegarlo en Insertar › Incorporar › Código.', icono: <Globe size={18} /> },
  { id: 'md', nombre: 'Markdown', detalle: 'Texto con formato, ideal para Notion, Obsidian o GitHub.', icono: <FileText size={18} /> },
  { id: 'doc', nombre: 'Word (.doc)', detalle: 'Se abre y edita en Word o Google Docs.', icono: <FileType2 size={18} /> },
]

export function DialogoExportar({ formato: fInicial }: { formato?: Formato }) {
  const b = useStore((s) => s.biblioteca)
  const cuadernoId = useStore((s) => s.ui.cuadernoId)
  const [formato, setFormato] = useState<Formato>(fInicial ?? 'pdf')
  const [alcance, setAlcance] = useState<AlcanceIndice>('cuaderno')
  const [trabajando, setTrabajando] = useState(false)
  const ids = useMemo(() => (cuadernoId ? cuadernosEnAlcance(b, cuadernoId, alcance) : alcance === 'global' ? cuadernosEnAlcance(b, Object.keys(b.cuadernos)[0] ?? '', 'global') : []), [b, cuadernoId, alcance])
  const nCaras = ids.reduce((n, id) => n + carasDeCuaderno(b, id).length, 0)
  const nombreBase = alcance === 'global' ? 'cuaderno-vivo_biblioteca' : `cuaderno-vivo_${nombreSeguro((alcance === 'cuaderno' && cuadernoId ? b.cuadernos[cuadernoId]?.titulo : alcance) ?? 'export')}`

  const exportar = async () => {
    await guardarAhora()
    const s = getStore()
    const { biblioteca, contenidos } = alcance === 'global' ? { biblioteca: s.biblioteca, contenidos: s.contenidos } : recortarBiblioteca(s.biblioteca, s.contenidos, ids)
    setTrabajando(true)
    try {
      let listo = true
      switch (formato) {
        case 'json':
          listo = await descargar(`${nombreBase}.json`, JSON.stringify(respaldoJSON(biblioteca, contenidos), null, 2), 'application/json')
          break
        case 'zip':
          listo = await descargar(`${nombreBase}.zip`, await zipCompleto(biblioteca, contenidos), 'application/zip')
          break
        case 'md':
          listo = await descargar(`${nombreBase}.md`, markdownDeCuadernos(biblioteca, contenidos, ids), 'text/markdown')
          break
        case 'html':
          listo = await descargar(`${nombreBase}.html`, htmlDeCuadernos(biblioteca, contenidos, { cuadernoIds: ids, conTinta: true }), 'text/html')
          break
        case 'doc':
          listo = await descargar(`${nombreBase}.doc`, wordDeCuadernos(biblioteca, contenidos, ids), 'application/msword')
          break
        case 'pdf': {
          const ok = await imprimirHTML(htmlParaImprimir(biblioteca, contenidos, ids))
          if (!ok) {
            listo = await descargar(`${nombreBase}_imprimir.html`, htmlParaImprimir(biblioteca, contenidos, ids), 'text/html')
            if (listo) s.avisar('Aquí no se puede imprimir: se guardó un HTML listo. Ábrelo y usa Imprimir › Guardar como PDF.', 'info')
            return
          }
          break
        }
        case 'sites': {
          const html = htmlDeCuadernos(biblioteca, contenidos, { cuadernoIds: ids, conTinta: true })
          const ok = await copiarAlPortapapeles(html)
          s.avisar(ok ? 'Código copiado. En Google Sites: Insertar › Incorporar › Código, y pega.' : 'No se pudo copiar; usa “Descargar HTML”.', ok ? 'ok' : 'error')
          return
        }
      }
      if (listo) s.avisar('Exportación lista')
    } catch (e) {
      s.avisar(`No se pudo exportar: ${e instanceof Error ? e.message : e}`, 'error')
    } finally {
      setTrabajando(false)
    }
  }

  return (
    <Modal
      titulo="Exportar"
      icono={<Download size={18} />}
      ancho={680}
      pie={
        <>
          {formato === 'sites' && (
            <a className="btn" href="https://sites.google.com/new" target="_blank" rel="noreferrer">
              <ExternalLink size={14} /> Abrir Google Sites
            </a>
          )}
          <span className="cv-espaciador" />
          <button className="btn" onClick={() => getStore().cerrarDialogo()}>
            Cerrar
          </button>
          <button className="btn primario" disabled={trabajando || (!ids.length && formato !== 'json' && formato !== 'zip')} onClick={exportar}>
            {formato === 'sites' ? <Copy size={14} /> : formato === 'pdf' ? <Printer size={14} /> : <Download size={14} />} {formato === 'sites' ? 'Copiar código' : formato === 'pdf' ? 'Imprimir / PDF' : 'Descargar'}
          </button>
        </>
      }
    >
      <div className="cv-formatos" role="radiogroup" aria-label="Formato">
        {FORMATOS.map((f) => (
          <button key={f.id} role="radio" aria-checked={formato === f.id} className={`cv-formato ${formato === f.id ? 'on' : ''}`} onClick={() => setFormato(f.id)}>
            {f.icono}
            <strong>{f.nombre}</strong>
            <small>{f.detalle}</small>
          </button>
        ))}
      </div>
      <Campo etiqueta="Qué exportar" id="ex-alc">
        <select id="ex-alc" value={alcance} onChange={(e) => setAlcance(e.target.value as AlcanceIndice)}>
          <option value="cuaderno" disabled={!cuadernoId}>
            Este cuaderno
          </option>
          <option value="libro" disabled={!cuadernoId}>
            Todo el libro
          </option>
          <option value="tomo" disabled={!cuadernoId}>
            Todo el tomo
          </option>
          <option value="global">Toda la biblioteca</option>
        </select>
      </Campo>
      <p className="cv-ayuda">
        {ids.length} cuaderno{ids.length === 1 ? '' : 's'} · {nCaras} cara{nCaras === 1 ? '' : 's'}
      </p>
    </Modal>
  )
}

/* -------------------------------------------------------------- Importar */

export function DialogoImportar() {
  const cuadernoId = useStore((s) => s.ui.cuadernoId)
  const [resultado, setResultado] = useState<ResultadoImport | null>(null)
  const [nombre, setNombre] = useState('')
  const [error, setError] = useState('')
  const [modo, setModo] = useState<'agregar' | 'reemplazar'>('agregar')
  const [texto, setTexto] = useState<{ html: string; nombre: string } | null>(null)
  const [destino, setDestino] = useState<'hoja' | 'cursor'>('hoja')
  const [pegado, setPegado] = useState('')

  const leer = async (f: File | undefined) => {
    if (!f) return
    setError('')
    setResultado(null)
    setTexto(null)
    setNombre(f.name)
    try {
      const t = await leerComoTexto(f)
      const ext = f.name.toLowerCase().split('.').pop() ?? ''
      if (ext === 'json') setResultado(importarJSON(t))
      else if (ext === 'md' || ext === 'markdown') setTexto({ html: markdownAHTML(t), nombre: f.name })
      else if (ext === 'html' || ext === 'htm') {
        const cuerpo = t.match(/<body[^>]*>([\s\S]*)<\/body>/i)?.[1] ?? t
        setTexto({ html: cuerpo.replace(/<script[\s\S]*?<\/script>/gi, '').replace(/<style[\s\S]*?<\/style>/gi, ''), nombre: f.name })
      } else setTexto({ html: textoAHTML(t), nombre: f.name })
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    }
  }

  const importarRespaldo = async () => {
    if (!resultado) return
    await guardarAhora()
    const s = getStore()
    await crearSnapshot(`Antes de importar «${nombre}»`, s.biblioteca, s.contenidos, true)
    if (modo === 'reemplazar') {
      s.cargar(resultado.biblioteca, resultado.contenidos, { cuadernoId: null, caraActivaId: null })
      await guardarTodo(resultado.biblioteca, resultado.contenidos)
    } else {
      const f = fusionar(s.biblioteca, s.contenidos, resultado)
      s.cargar(f.biblioteca, f.contenidos, { cuadernoId: s.ui.cuadernoId })
      await guardarTodo(f.biblioteca, f.contenidos)
    }
    s.cerrarDialogo()
    s.avisar(`Importado: ${resultado.resumen}. Hay una versión guardada de antes por si quieres volver.`)
  }

  const importarTexto = (html: string) => {
    const s = getStore()
    const json = htmlAJSON(html)
    if (destino === 'cursor') {
      const ed = editorDestino()
      if (!ed) return s.avisar('Haz clic primero dentro de una hoja.', 'info')
      ed.chain().focus().insertContent(json.content ?? []).run()
    } else {
      if (!cuadernoId) return s.avisar('Abre primero un cuaderno.', 'info')
      const cu = s.biblioteca.cuadernos[cuadernoId]
      const ultHoja = cu.hojaIds[cu.hojaIds.length - 1]
      const ultCara = ultHoja ? s.biblioteca.hojas[ultHoja]?.caraIds.slice(-1)[0] : null
      const { caraIds } = s.crearHoja({ cuadernoId, despuesDeHojaId: ultHoja ?? null, heredarDeCaraId: ultCara, ambasCaras: true, contenidoA: json, titulo: texto?.nombre.replace(/\.[^.]+$/, '') ?? '' })
      if (caraIds[0]) s.irA(caraIds[0])
    }
    s.cerrarDialogo()
    s.avisar('Contenido importado. Si no cabe en una cara, pasa solo a la siguiente.')
  }

  return (
    <Modal
      titulo="Importar"
      icono={<Upload size={18} />}
      ancho={620}
      pie={
        <>
          <button className="btn" onClick={() => getStore().cerrarDialogo()}>
            Cancelar
          </button>
          {resultado && (
            <button className="btn primario" onClick={importarRespaldo}>
              Importar respaldo
            </button>
          )}
          {texto && (
            <button className="btn primario" onClick={() => importarTexto(texto.html)}>
              Importar texto
            </button>
          )}
          {!resultado && !texto && (
            <button className="btn primario" disabled={!pegado.trim()} onClick={() => importarTexto(/<[a-z][\s\S]*>/i.test(pegado) ? pegado : markdownAHTML(pegado))}>
              Importar lo pegado
            </button>
          )}
        </>
      }
    >
      <label
        className="cv-soltar"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault()
          void leer(e.dataTransfer.files[0])
        }}
      >
        <input type="file" accept=".json,.md,.markdown,.txt,.html,.htm" onChange={(e) => void leer(e.target.files?.[0])} />
        <span>{nombre || 'Arrastra o elige un archivo: respaldo .json (de esta app o de las versiones HTML anteriores), .md, .txt o .html'}</span>
      </label>
      {error && <p className="cv-aviso">{error}</p>}
      {resultado && (
        <>
          <p className="cv-ok">Reconocido: {resultado.resumen}.</p>
          <fieldset className="cv-opciones">
            <legend>¿Cómo importarlo?</legend>
            <label className="cv-check">
              <input type="radio" name="imodo" checked={modo === 'agregar'} onChange={() => setModo('agregar')} />
              <span>
                <strong>Agregar</strong> a lo que ya tengo (no se borra nada)
              </span>
            </label>
            <label className="cv-check">
              <input type="radio" name="imodo" checked={modo === 'reemplazar'} onChange={() => setModo('reemplazar')} />
              <span>
                <strong>Reemplazar</strong> toda la biblioteca (antes se guarda una versión para poder volver)
              </span>
            </label>
          </fieldset>
        </>
      )}
      {(texto || (!resultado && !nombre)) && (
        <fieldset className="cv-opciones">
          <legend>¿Dónde va el texto?</legend>
          <label className="cv-check">
            <input type="radio" name="idest" checked={destino === 'hoja'} onChange={() => setDestino('hoja')} />
            <span>En una hoja nueva al final del cuaderno</span>
          </label>
          <label className="cv-check">
            <input type="radio" name="idest" checked={destino === 'cursor'} onChange={() => setDestino('cursor')} />
            <span>Donde está el cursor</span>
          </label>
        </fieldset>
      )}
      {!resultado && !nombre && (
        <Campo etiqueta="…o pega aquí texto, Markdown o HTML" id="imp-pegar">
          <textarea id="imp-pegar" className="cv-area-texto" rows={6} value={pegado} onChange={(e) => setPegado(e.target.value)} />
        </Campo>
      )}
    </Modal>
  )
}
