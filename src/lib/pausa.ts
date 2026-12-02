/**
 * Pestaña en pausa: la app se abrió en otra pestaña de este navegador. Mientras está en pausa, esta pestaña
 * no guarda ni sincroniza, porque su copia de la biblioteca es más vieja y guardaría encima de lo nuevo
 * (la biblioteca entera, con Mis niveles y el avance de los ejercicios, se escribe junta).
 */
let pausada = false
export const estaPausada = () => pausada
export function pausar() {
  pausada = true
}
