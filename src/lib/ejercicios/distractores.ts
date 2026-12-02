import type { Ejercicio } from './tipos'

/**
 * Variante difícil de los ejercicios de ordenar (José, 2 dic 2026): «15 opciones: las correctas en orden
 * y 10 parecidas». Cada paso que no va dice por qué, para que el error enseñe. Son pasos que se ven
 * razonables pero no sirven para lo que pide el enunciado (otra opción del menú, el orden al revés, una
 * mala práctica, un paso de otro proceso).
 */
const d = (t: string, porque: string) => ({ t, porque })

export const DISTRACTORES: Record<string, { t: string; porque: string }[]> = {
  // Tabla dinámica con % del total (5 pasos)
  'xl-12': [
    d('Seleccionar solo la columna Sueldo antes de insertar', 'la tabla dinámica necesita toda la planilla; sin la columna Área no hay por qué agrupar.'),
    d('Insertar › Gráfico › Columnas', 'eso hace un gráfico, no una tabla que resume por área.'),
    d('Arrastrar «Área» a Valores', 'en Valores, Área se cuenta (Cuenta de Área); para agrupar va en Filas.'),
    d('Arrastrar «Sueldo» a Filas', 'saldría una fila por cada sueldo distinto, no la suma por área.'),
    d('Arrastrar «Nombre» a Filas', 'saldría una fila por persona, no por área.'),
    d('Cambiar «Suma de Sueldo» a «Cuenta de Sueldo»', 'contaría personas en vez de sumar la planilla.'),
    d('Escribir =D2/SUMA(D2:D7) al lado de la tabla dinámica', 'da el % de cada persona, no el de cada área, y no se ajusta si cambias la tabla dinámica.'),
    d('Clic derecho en un valor › Mostrar valores como › % del total de filas', 'con solo Área en Filas, cada fila daría 100 %.'),
    d('Datos › Quitar duplicados en la planilla', 'no hace falta: la tabla dinámica agrupa sola, sin tocar los datos de origen.'),
    d('Arrastrar «Ingreso» a Filtros y elegir 2025', 'dejaría solo a quienes ingresaron en 2025; el enunciado pide toda la planilla.'),
  ],
  // Unir 12 archivos de asistencia (6 pasos)
  'xl-13': [
    d('Datos › Obtener datos › Desde archivo › Desde un libro de Excel', 'eso trae un solo archivo; para los 12 se usa «Desde carpeta».'),
    d('Abrir cada archivo y copiar y pegar sus filas en una hoja', 'es a mano: el próximo mes habría que repetirlo todo.'),
    d('Elegir la carpeta y pulsar «Cargar»', 'cargaría la lista de archivos (nombre, fecha, carpeta…), no los datos que tienen dentro.'),
    d('Cambiar los tipos de datos antes de elegir la hoja de ejemplo', 'primero se elige qué hoja se combina; los tipos se ajustan sobre las columnas ya combinadas.'),
    d('Usar la primera fila como encabezado en cada uno de los 12 archivos, uno por uno', 'se hace una vez en el archivo de ejemplo y Power Query lo repite en todos.'),
    d('Quitar la columna de fechas', 'la fecha hace falta: sin ella no sabes de qué día es cada marcación.'),
    d('Inicio › Combinar consultas con la tabla de empleados', 'combinar consultas agrega columnas de otra tabla (como un BUSCARV); juntar las filas de los 12 archivos lo hace «Desde carpeta».'),
    d('Insertar › Tabla dinámica › Desde la carpeta', 'una tabla dinámica no lee una carpeta de archivos.'),
    d('Guardar el libro como CSV', 'no hace falta, y un CSV no guarda las consultas de Power Query.'),
  ],
  // Limpiar en Power Query (6 pasos)
  'pbi-05': [
    d('Cambiar el tipo de Sueldo antes de quitar las filas de título', 'las filas de título tienen texto en esa columna: el cambio daría errores.'),
    d('Usar la primera fila como encabezado antes de quitar las 3 filas de título', 'el encabezado quedaría con el título del reporte, no con los nombres de las columnas.'),
    d('Quitar las 3 filas inferiores', 'los títulos están arriba, no abajo.'),
    d('Cambiar el tipo de Sueldo a texto', 'ya viene como texto; hay que pasarlo a número para poder sumarlo.'),
    d('Escribir los montos a mano en una columna nueva', 'es a mano y no se repite al actualizar.'),
    d('Cerrar y aplicar, y limpiar después con DAX', 'la limpieza va en Power Query, antes de cargar; DAX es para los cálculos.'),
    d('Quitar la columna Sueldo y crearla de nuevo', 'se perderían los montos.'),
    d('Transponer la tabla', 'pondría las filas como columnas; la planilla ya viene con una fila por pago.'),
    d('Agrupar por Área antes de cambiar los tipos', 'se pierde el detalle y la suma falla con montos que todavía son texto.'),
  ],
  // Tabla calendario (5 pasos)
  'pbi-09': [
    d('Inicio › Nueva medida', 'una medida da un solo valor; el calendario es una tabla.'),
    d('Calendario = VALUES(Planilla[Fecha])', 'solo trae las fechas con pagos: quedarían huecos.'),
    d('Calendario = CALENDAR(2026, 2026)', 'CALENDAR pide dos fechas (inicio y fin), no dos años.'),
    d('Agregar Año y Mes como medidas', 'Año y Mes son columnas de cada fecha, no medidas.'),
    d('Relacionar Calendario[Mes] con Planilla[Fecha]', 'la relación va de fecha a fecha.'),
    d('Hacer la relación varios a varios entre Calendario y Planilla', 'cada fecha está una sola vez en Calendario: es uno a varios.'),
    d('Marcar Planilla como tabla de fechas', 'se marca la tabla calendario, que tiene todas las fechas sin repetir.'),
    d('Borrar la columna Fecha de Planilla', 'sin ella no hay con qué relacionar el calendario.'),
    d('Poner el filtro de la relación en ambas direcciones', 'lo normal es que el calendario filtre a Planilla (una dirección); en ambas puede dar totales raros.'),
    d('Calendario = Planilla', 'copiaría la planilla entera, con fechas repetidas y huecos.'),
  ],
  // Aprobación de vacaciones (5 pasos)
  'pp-03': [
    d('Desencadenador: cuando se modifica un archivo en OneDrive', 'las solicitudes están en una lista de SharePoint, no en OneDrive.'),
    d('Desencadenador: periódicamente, una vez al día', 'revisaría la lista una vez al día; el pedido es reaccionar cuando se crea la solicitud.'),
    d('Enviar un correo al jefe y terminar el flujo', 'un correo no registra la respuesta: el flujo no sabría si aprobó.'),
    d('Iniciar y esperar una aprobación enviada al mismo trabajador', 'aprueba el jefe, no quien pide.'),
    d('Condición: ¿el resultado es «Rechazar»? Sí: actualizar a «Aprobada»', 'está al revés: «Rechazar» debe terminar en «Rechazada».'),
    d('Eliminar el elemento de la lista si se rechaza', 'se pierde el registro; se actualiza a «Rechazada».'),
    d('Actualizar el elemento a «Aprobada» antes de pedir la aprobación', 'quedaría aprobada sin que el jefe responda.'),
    d('Aplicar a cada uno de los elementos de la lista', 'el desencadenador ya trae la solicitud nueva; recorrer toda la lista volvería a procesar las antiguas.'),
    d('Crear un elemento nuevo en la lista con el resultado', 'se actualiza la misma solicitud; uno nuevo la duplicaría.'),
    d('Avisar al trabajador que está aprobada apenas la pide', 'todavía no hay respuesta del jefe.'),
  ],
  // Alta de un trabajador nuevo (6 pasos)
  'm365-01': [
    d('Usuarios › Contactos › Agregar un contacto', 'un contacto es una persona externa, sin cuenta ni licencia.'),
    d('Grupos › Agregar un grupo, sin crear el usuario', 'primero debe existir la cuenta de la persona.'),
    d('Asignarle el rol de Administrador global', 'mínimo privilegio: una persona de RR. HH. no necesita ser administradora.'),
    d('Usar la misma contraseña para todos los nuevos, sin pedir que la cambien', 'es inseguro: la contraseña temporal se cambia al entrar.'),
    d('Darle la cuenta de otra persona del área', 'cada persona necesita su propia cuenta: así queda registro de quién hizo qué.'),
    d('Bloquear el inicio de sesión del usuario', 'eso se hace en una baja, no en un alta.'),
    d('Agregarla como usuario invitado (de otra organización)', 'los invitados son personas de fuera de la empresa.'),
    d('Eliminar el usuario y volver a crearlo', 'no hace falta en un alta.'),
    d('Asignar la licencia a nombre del área en vez de la persona', 'las licencias se asignan a usuarios (o a grupos de usuarios), no a un nombre de área.'),
  ],
  // Verificar el dominio de la empresa (6 pasos)
  'm365-03': [
    d('Usuarios › Usuarios activos › Agregar dominio', 'los dominios están en Configuración › Dominios.'),
    d('Escribir www.empresa.com', 'se agrega el dominio, sin «www».'),
    d('Crear primero los registros MX', 'primero se prueba que el dominio es tuyo (TXT); los MX van después.'),
    d('Crear un registro A con la dirección IP de Microsoft', 'la verificación pide un registro TXT (o MX), no un A.'),
    d('Escribir el valor MS=… dentro del registro MX', 'son tipos distintos: el valor MS=… va en un registro TXT.'),
    d('Borrar los registros MX antiguos antes de verificar', 'se cortaría el correo actual antes de tener listo el nuevo.'),
    d('Verificar enseguida y, si falla, eliminar el dominio', 'el DNS puede tardar en propagarse: se espera y se vuelve a verificar.'),
    d('Agregar el SPF antes de verificar el dominio', 'primero se verifica la propiedad; los registros del servicio (MX, SPF) van al final.'),
    d('Crear el TXT en la configuración de Outlook', 'el TXT se crea donde se administra el DNS del dominio (el proveedor), no en Outlook.'),
  ],
  // Proceso de selección en BPMN (6 pasos)
  'proc-03': [
    d('Evento de inicio: se contrata a la persona', 'eso es el final del proceso, no el inicio.'),
    d('Evento de inicio: llega un CV', 'en este proceso todo empieza cuando se aprueba la vacante.'),
    d('Tarea: entrevistar antes de publicar la oferta', 'sin publicar no hay candidatos.'),
    d('Tarea: firmar el contrato antes de la entrevista', 'el contrato va después de elegir a la persona.'),
    d('Compuerta sin salida para el «No»', 'cada salida de una compuerta debe llevar a algún sitio.'),
    d('Evento de fin: se publica la oferta', 'publicar es una tarea del medio, no el final.'),
    d('Flujo de mensaje entre dos tareas del mismo carril', 'dentro de un proceso las tareas se unen con flujo de secuencia; el de mensaje es entre participantes distintos (pools).'),
    d('Tarea: dar de baja al trabajador', 'es de otro proceso (ceses).'),
    d('Evento de fin: CV filtrados', 'aún falta entrevistar y cubrir la vacante.'),
  ],
}

/** Agrega los distractores a los ejercicios de ordenar que los tienen. */
export function conDistractores(e: Ejercicio): Ejercicio {
  const ds = DISTRACTORES[e.id]
  return ds && e.check.tipo === 'orden' ? { ...e, check: { ...e.check, distractores: ds } } : e
}
