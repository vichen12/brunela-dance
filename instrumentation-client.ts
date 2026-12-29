import { conAccionesEnteras } from "./src/lib/accion-entera";

// Next corre este archivo antes de hidratar la pagina.
window.fetch = conAccionesEnteras(window.fetch.bind(window));
