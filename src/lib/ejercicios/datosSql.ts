/**
 * Tablas de práctica para los ejercicios de SQL (datos inventados de una empresa pequeña).
 * El texto se compara tal cual (el motor distingue mayúsculas): escribe 'Recursos Humanos', no 'recursos humanos'.
 */

export interface TablaSQL {
  nombre: string
  descripcion: string
  columnas: { nombre: string; tipo: string; que: string }[]
  filas: (string | number | null)[][]
}

export const TABLAS_SQL: TablaSQL[] = [
  {
    nombre: 'areas',
    descripcion: 'Áreas de la empresa.',
    columnas: [
      { nombre: 'id', tipo: 'INT', que: 'Código del área' },
      { nombre: 'nombre', tipo: 'STRING', que: 'Nombre del área' },
      { nombre: 'sede', tipo: 'STRING', que: 'Ciudad' },
    ],
    filas: [
      [1, 'Recursos Humanos', 'Lima'],
      [2, 'Tecnología', 'Lima'],
      [3, 'Finanzas', 'Arequipa'],
      [4, 'Legal', 'Lima'],
    ],
  },
  {
    nombre: 'empleados',
    descripcion: 'Trabajadores. activo = 1 trabaja hoy; 0 ya cesó. area_id y jefe_id pueden estar vacíos (NULL).',
    columnas: [
      { nombre: 'id', tipo: 'INT', que: 'Código del trabajador' },
      { nombre: 'dni', tipo: 'STRING', que: 'DNI' },
      { nombre: 'nombre', tipo: 'STRING', que: 'Nombre y apellido' },
      { nombre: 'area_id', tipo: 'INT', que: 'Área (areas.id)' },
      { nombre: 'cargo', tipo: 'STRING', que: 'Puesto' },
      { nombre: 'sueldo', tipo: 'NUMBER', que: 'Sueldo mensual (S/)' },
      { nombre: 'ingreso', tipo: 'STRING', que: 'Fecha de ingreso (AAAA-MM-DD)' },
      { nombre: 'jefe_id', tipo: 'INT', que: 'Jefe directo (empleados.id)' },
      { nombre: 'activo', tipo: 'INT', que: '1 = activo, 0 = cesado' },
    ],
    filas: [
      [1, '45879632', 'Ana Torres', 1, 'Jefa de RR. HH.', 6500, '2019-03-01', null, 1],
      [2, '70214589', 'Luis Quispe', 1, 'Analista de planillas', 3200, '2022-07-15', 1, 1],
      [3, '46985213', 'Rosa Huamán', 2, 'Analista de datos', 4100, '2021-01-10', 6, 1],
      [4, '72036541', 'Pedro Salas', 3, 'Asistente contable', 2300, '2024-02-01', 7, 1],
      [5, '41256987', 'Carla Rojas', 1, 'Practicante', 1500, '2025-08-01', 2, 1],
      [6, '43698521', 'Jorge Paredes', 2, 'Jefe de Tecnología', 7200, '2018-05-20', null, 1],
      [7, '40125874', 'Lucía Mendoza', 3, 'Jefa de Finanzas', 6800, '2020-09-14', null, 1],
      [8, '75896412', 'Diego Flores', 2, 'Analista de datos', 3900, '2023-04-03', 6, 0],
      [9, '47852136', 'María Castillo', null, 'Practicante', 1500, '2026-10-01', null, 1],
    ],
  },
  {
    nombre: 'asistencias',
    descripcion: 'Marcaciones diarias: horas trabajadas y minutos de tardanza.',
    columnas: [
      { nombre: 'empleado_id', tipo: 'INT', que: 'Trabajador (empleados.id)' },
      { nombre: 'fecha', tipo: 'STRING', que: 'Día (AAAA-MM-DD)' },
      { nombre: 'horas', tipo: 'NUMBER', que: 'Horas trabajadas' },
      { nombre: 'tardanza_min', tipo: 'INT', que: 'Minutos de tardanza (0 = puntual)' },
    ],
    filas: [
      [2, '2026-10-30', 8, 25],
      [2, '2026-11-02', 8, 0],
      [2, '2026-11-03', 8, 10],
      [2, '2026-11-04', 9, 0],
      [2, '2026-11-05', 8, 15],
      [2, '2026-11-06', 8, 5],
      [3, '2026-11-02', 8, 0],
      [3, '2026-11-03', 10, 0],
      [3, '2026-11-04', 8, 0],
      [4, '2026-11-02', 8, 20],
      [4, '2026-11-03', 8, 0],
      [5, '2026-11-02', 6, 0],
      [5, '2026-11-03', 6, 30],
      [5, '2026-11-04', 6, 12],
    ],
  },
]
