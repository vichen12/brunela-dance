/**
 * Los correos propios del estudio. Cada funcion devuelve { asunto, html, texto }
 * listo para `enviarCorreo()`. Ninguna envia nada ni consulta la base: reciben
 * los datos ya resueltos.
 *
 * Quien las manda y cuando: src/features/correos/disparadores.ts, siempre por
 * enviarUnaVez() (nunca dos veces la misma; ver 20261009_3_correos_enviados.sql).
 */

import { plantillaCorreo, textoPlano, SITIO, type PlantillaCorreo } from "./plantilla-base";

export interface CorreoArmado {
  asunto: string;
  html: string;
  texto: string;
}

const RUTA_ESTUDIO = `${SITIO}/dashboard`;
const RUTA_PLAN = `${SITIO}/dashboard/plan`;
const RUTA_CLASES_EN_VIVO = `${SITIO}/dashboard/live`;

function armar(asunto: string, p: PlantillaCorreo): CorreoArmado {
  return { asunto, html: plantillaCorreo(p), texto: textoPlano(p) };
}

function saludo(nombre?: string | null): string {
  const limpio = nombre?.trim().split(/\s+/)[0];
  return limpio ? `Hola, ${limpio}` : "Hola";
}

function dias(n: number): string {
  return n === 1 ? "1 día" : `${n} días`;
}

const MOTIVO_CUENTA = "Recibiste este correo porque tenés una cuenta en Brunela Dance.";

// ---------------------------------------------------------------------------

export function bienvenidaAlumna(datos: { nombre?: string | null; urlEstudio?: string }): CorreoArmado {
  return armar("Ya estás adentro del estudio 💗", {
    preheader: "Tu lugar en el estudio ya está listo. Te cuento por dónde empezar.",
    etiqueta: "Bienvenida",
    titulo: "Qué lindo tenerte en el estudio",
    saludo: saludo(datos.nombre),
    parrafos: [
      "Ya tenés tu lugar en Brunela Dance. Acá vas a encontrar las clases, los planes de trabajo y las sesiones en vivo, todo en un mismo lugar y a tu ritmo.",
      "Si no sabés por dónde arrancar, elegí **una clase corta** de la biblioteca y hacela hoy. Lo importante es empezar; la constancia se arma después.",
    ],
    boton: { texto: "Entrar al estudio", url: datos.urlEstudio ?? RUTA_ESTUDIO },
    nota: "¿Tenés alguna duda o una lesión que tenga que saber? Respondé este correo y lo vemos juntas.",
    motivo: "Recibiste este correo porque acabás de crear tu cuenta en Brunela Dance.",
  });
}

export function accesoGratisPorVencer(datos: {
  nombre?: string | null;
  diasRestantes: number;
  urlPlan?: string;
}): CorreoArmado {
  const n = Math.max(1, Math.round(datos.diasRestantes));
  const cuando = n === 1 ? "mañana" : `en ${dias(n)}`;
  return armar(n === 1 ? "Mañana termina tu acceso gratis" : `Te quedan ${dias(n)} de acceso gratis`, {
    preheader: `Tu acceso gratis termina ${cuando}. Elegí tu plan para seguir sin cortar.`,
    etiqueta: "Tu acceso gratis",
    titulo: n === 1 ? "Mañana termina tu acceso gratis" : `Te quedan ${dias(n)} de acceso gratis`,
    saludo: saludo(datos.nombre),
    parrafos: [
      `Tu período de prueba termina **${cuando}**. Si te viene sirviendo, elegí tu plan y seguí entrenando sin cortar el ritmo.`,
      "Tu progreso queda guardado igual: cuando vuelvas, retomás exactamente donde lo dejaste.",
    ],
    boton: { texto: "Elegir mi plan", url: datos.urlPlan ?? RUTA_PLAN },
    nota: "Podés cambiar de plan o cancelar cuando quieras desde tu cuenta, sin llamar a nadie.",
    motivo: MOTIVO_CUENTA,
  });
}

export function accesoGratisTerminado(datos: { nombre?: string | null; urlPlan?: string }): CorreoArmado {
  return armar("Terminó tu acceso gratis", {
    preheader: "Tu progreso sigue guardado. Elegí tu plan cuando quieras volver.",
    etiqueta: "Tu acceso gratis",
    titulo: "Terminó tu acceso gratis",
    saludo: saludo(datos.nombre),
    parrafos: [
      "Gracias por probar el estudio estos días. Tu período gratis ya terminó, así que por ahora las clases quedan en pausa.",
      "**Tu progreso no se pierde.** Cuando elijas tu plan, retomás exactamente donde lo dejaste.",
    ],
    boton: { texto: "Volver al estudio", url: datos.urlPlan ?? RUTA_PLAN },
    nota: "Si algo no te convenció, me encantaría saberlo: respondé este correo y contame.",
    motivo: MOTIVO_CUENTA,
  });
}

export interface DatosClaseEnVivo {
  nombre?: string | null;
  /** Titulo de la clase, tal como se ve en el estudio. */
  titulo: string;
  /** Ya formateada para la alumna: "Jueves 16 de octubre". */
  fecha: string;
  /** Ya formateada, con zona si hace falta: "19:00 (hora de Barcelona)". */
  hora: string;
  /** Pagina de la clase dentro del estudio. */
  urlClase?: string;
}

export function recordatorioClaseEnVivo(datos: DatosClaseEnVivo): CorreoArmado {
  return armar(`Hoy bailamos: ${datos.titulo}`, {
    preheader: `${datos.fecha} a las ${datos.hora}. Tené el espacio listo y el agua cerca.`,
    etiqueta: "Clase en vivo",
    titulo: "Te espero en la clase en vivo",
    saludo: saludo(datos.nombre),
    parrafos: ["Te recuerdo que tenés lugar reservado. El enlace para entrar aparece en la página de la clase un rato antes de empezar."],
    detalles: [
      { etiqueta: "Clase", valor: datos.titulo },
      { etiqueta: "Fecha", valor: datos.fecha },
      { etiqueta: "Hora", valor: datos.hora },
    ],
    boton: { texto: "Ver la clase", url: datos.urlClase ?? RUTA_CLASES_EN_VIVO },
    nota: "**Antes de empezar:** ropa cómoda, un espacio despejado y agua cerca. Si al final no podés venir, cancelá la reserva así otra persona aprovecha el lugar.",
    motivo: "Recibiste este correo porque reservaste lugar en esta clase en vivo.",
  });
}

/** Cuando Brunela publica una clase en vivo: a todas las que la pueden ver. */
export function claseEnVivoProgramada(datos: DatosClaseEnVivo & {
  urlClase: string;
  /** "Lunes 5 de enero, 10:00 (hora de Madrid)", solo si todavia no abrieron. */
  abrenReservas?: string | null;
  urlBaja: string;
}): CorreoArmado {
  return armar(`Nueva clase en vivo: ${datos.titulo}`, {
    preheader: `${datos.fecha} a las ${datos.hora}. Reservá tu lugar.`,
    etiqueta: "Clase en vivo",
    titulo: "Programé una clase en vivo",
    saludo: saludo(datos.nombre),
    parrafos: [
      datos.abrenReservas
        ? "Ya tiene día y hora. Anotala, y cuando abran las reservas guardá tu lugar."
        : "Ya tiene día y hora. Si querés venir, **reservá tu lugar** desde el botón de abajo.",
    ],
    detalles: [
      { etiqueta: "Clase", valor: datos.titulo },
      { etiqueta: "Fecha", valor: datos.fecha },
      { etiqueta: "Hora", valor: datos.hora },
      ...(datos.abrenReservas ? [{ etiqueta: "Reservas desde", valor: datos.abrenReservas }] : []),
    ],
    boton: { texto: datos.abrenReservas ? "Ver la clase" : "Reservar mi lugar", url: datos.urlClase },
    motivo: "Recibiste este correo porque tenés una cuenta en Brunela Dance y podés participar de esta clase.",
    baja: { texto: "No quiero más avisos de clases nuevas", url: datos.urlBaja },
  });
}

/** Al agendar una sesion privada, suelta o que se repite todas las semanas. */
export function sesionPrivadaAgendada(datos: {
  nombre?: string | null;
  /** "Jueves 16 de octubre" o "Todos los lunes y miércoles". */
  fecha: string;
  hora: string;
  /** Solo en la que se repite: la fecha desde la que empieza. */
  desde?: string | null;
  conEnlace: boolean;
  urlSesiones: string;
}): CorreoArmado {
  const semanal = !!datos.desde;
  return armar(semanal ? "Te agendé tus sesiones privadas" : `Te agendé una sesión privada: ${datos.fecha}`, {
    preheader: `${datos.fecha} a las ${datos.hora}.`,
    etiqueta: "Sesión privada",
    titulo: semanal ? "Ya tenés tus sesiones agendadas" : "Ya tenés tu sesión agendada",
    saludo: saludo(datos.nombre),
    parrafos: [
      datos.conEnlace
        ? "El enlace para entrar ya está en tu estudio, en Sesiones privadas."
        : "El enlace para entrar lo vas a encontrar en tu estudio, en Sesiones privadas, antes de empezar.",
    ],
    detalles: [
      { etiqueta: semanal ? "Días" : "Fecha", valor: datos.fecha },
      { etiqueta: "Hora", valor: datos.hora },
      ...(datos.desde ? [{ etiqueta: "Desde", valor: datos.desde }] : []),
    ],
    boton: { texto: semanal ? "Ver mis sesiones" : "Ver mi sesión", url: datos.urlSesiones },
    nota: "¿No te queda bien ese horario? Respondé este correo y buscamos otro momento.",
    motivo: "Recibiste este correo porque Brunela te agendó una sesión privada. Podés apagar estos avisos en Mi perfil.",
  });
}

/** Un dia antes y una hora antes, para la clase en vivo y para la privada. */
export function recordatorioDeClase(datos: {
  nombre?: string | null;
  privada: boolean;
  /** Titulo de la clase en vivo. En la privada no se manda: el titulo es de Brunela. */
  titulo: string;
  fecha: string;
  hora: string;
  cuando: "dia" | "hora";
  dia: "Hoy" | "Mañana";
  /** Meet o Zoom, si ya esta cargado y ella puede entrar. */
  enlace?: string | null;
  codigo?: string | null;
  /** La pagina de la clase en el estudio. */
  urlClase: string;
}): CorreoArmado {
  const que = datos.privada ? "tu sesión privada" : datos.titulo;
  const horaCorta = datos.hora.slice(0, 5);
  const asunto = datos.cuando === "hora" ? `En un rato empieza ${que} (${horaCorta})` : `${datos.dia} a las ${horaCorta}: ${que}`;
  return armar(asunto, {
    preheader: datos.enlace ? "Acá tenés el enlace para entrar." : `${datos.fecha} a las ${datos.hora}. Te espero.`,
    etiqueta: datos.privada ? "Sesión privada" : "Clase en vivo",
    titulo: datos.cuando === "hora" ? "En un rato empezamos" : `${datos.dia} nos vemos`,
    saludo: saludo(datos.nombre),
    parrafos: [
      datos.enlace
        ? "Con el botón de abajo entrás directo a la clase. Guardá este correo para tenerlo a mano."
        : "El enlace para entrar lo vas a encontrar en tu estudio, en el botón de abajo.",
    ],
    detalles: [
      { etiqueta: "Clase", valor: datos.privada ? "Sesión privada con Brunela" : datos.titulo },
      { etiqueta: "Fecha", valor: datos.fecha },
      { etiqueta: "Hora", valor: datos.hora },
      ...(datos.enlace && datos.codigo ? [{ etiqueta: "Código para entrar", valor: datos.codigo }] : []),
    ],
    boton: datos.enlace ? { texto: "Entrar a la clase", url: datos.enlace } : { texto: "Ver mi clase", url: datos.urlClase },
    nota: datos.privada
      ? "¿No llegás? Respondé este correo y buscamos otro momento."
      : "**Antes de empezar:** ropa cómoda, un espacio despejado y agua cerca. Si al final no podés venir, cancelá la reserva así otra persona aprovecha el lugar.",
    motivo: datos.privada
      ? "Recibiste este correo porque tenés una sesión privada agendada con Brunela. Podés apagar los recordatorios en Mi perfil."
      : "Recibiste este correo porque reservaste lugar en esta clase en vivo. Podés apagar los recordatorios en Mi perfil.",
  });
}

export function recordatorioOnboarding(datos: { nombre?: string | null; url: string; urlBaja?: string | null }): CorreoArmado {
  return armar("Te falta un paso para empezar 💗", {
    preheader: "Son dos minutos: contame tu nivel y qué querés trabajar.",
    etiqueta: "Tu cuenta",
    titulo: "Te falta un paso para entrar al estudio",
    saludo: saludo(datos.nombre),
    parrafos: [
      "Vi que creaste tu cuenta pero no llegaste a completar tus datos. Son **dos minutos**: me contás tu nivel y qué querés trabajar, y seguís.",
      "Con eso te puedo acompañar mejor desde la primera clase.",
    ],
    boton: { texto: "Completar mis datos", url: datos.url },
    nota: "¿No te acordás la contraseña? En la pantalla de ingreso tocá «Olvidé mi contraseña». Y si algo no te funciona, respondé este correo y te ayudo.",
    motivo: MOTIVO_CUENTA,
    ...(datos.urlBaja ? { baja: { texto: "No quiero recibir más correos como este", url: datos.urlBaja } } : {}),
  });
}

export function recordatorioSesionPrivada(datos: { nombre?: string | null; fecha: string; hora: string; conEnlace: boolean; url?: string }): CorreoArmado {
  return armar("Hoy tenemos tu sesión privada 💗", {
    preheader: `${datos.fecha} a las ${datos.hora}. Te espero.`,
    etiqueta: "Sesión privada",
    titulo: "Hoy es tu sesión privada",
    saludo: saludo(datos.nombre),
    parrafos: [
      datos.conEnlace
        ? "Te recuerdo que hoy nos vemos. El enlace para entrar ya está en tu página de Sesiones privadas."
        : "Te recuerdo que hoy nos vemos. El enlace para entrar lo vas a encontrar en tu página de Sesiones privadas.",
    ],
    detalles: [
      { etiqueta: "Fecha", valor: datos.fecha },
      { etiqueta: "Hora", valor: datos.hora },
    ],
    boton: { texto: "Ver mi sesión", url: datos.url ?? `${SITIO}/dashboard/sesiones-privadas` },
    nota: "¿No llegás? Respondé este correo y buscamos otro momento.",
    motivo: "Recibiste este correo porque tenés una sesión privada agendada con Brunela.",
  });
}

export function invitacionAClaseEnVivo(datos: DatosClaseEnVivo): CorreoArmado {
  return armar(`Brunela te invitó a una clase en vivo: ${datos.titulo}`, {
    preheader: `Una invitación personal para ${datos.fecha} a las ${datos.hora}.`,
    etiqueta: "Invitación",
    titulo: "Tenés una invitación a una clase en vivo",
    saludo: saludo(datos.nombre),
    parrafos: [
      "Te guardé un lugar en esta clase, aunque no esté incluida en tu plan. Es una invitación personal: **solo tenés que reservar** para confirmar que venís.",
    ],
    detalles: [
      { etiqueta: "Clase", valor: datos.titulo },
      { etiqueta: "Fecha", valor: datos.fecha },
      { etiqueta: "Hora", valor: datos.hora },
    ],
    boton: { texto: "Reservar mi lugar", url: datos.urlClase ?? RUTA_CLASES_EN_VIVO },
    nota: "El enlace para entrar a la clase aparece en la misma página una vez que reservás.",
    motivo: "Recibiste este correo porque Brunela te invitó a una clase en vivo del estudio.",
  });
}

// ---------------------------------------------------------------------------

/**
 * Aviso a BRUNELA (no a la alumna): alguien empezo un plan, una prueba gratis
 * o compro un pack. Lo manda el webhook de Stripe una sola vez por suscripcion
 * o compra (ver avisarAdminDeAlta en src/features/correos/disparadores.ts).
 */
export function avisoAdminNuevaAlta(datos: {
  nombre?: string | null;
  correo: string;
  queHizo: string;
  detalles: { etiqueta: string; valor: string }[];
  urlFicha: string;
}): CorreoArmado {
  const quien = datos.nombre?.trim() || datos.correo;
  return armar(`Nueva alumna: ${quien} 🎉`, {
    preheader: `${quien} ${datos.queHizo.toLowerCase()}.`,
    etiqueta: "Aviso del estudio",
    titulo: "Tenés una alumna nueva",
    parrafos: [`**${quien}** ${datos.queHizo.charAt(0).toLowerCase()}${datos.queHizo.slice(1)}.`],
    detalles: [{ etiqueta: "Correo", valor: datos.correo }, ...datos.detalles],
    boton: { texto: "Ver su ficha", url: datos.urlFicha },
    firma: false,
    motivo: "Recibiste este aviso porque sos la administradora de Brunela Dance.",
  });
}

// ---------------------------------------------------------------------------

/**
 * Brunela subio (o publico) una clase que esta alumna puede ver. Lo manda
 * src/features/correos/disparadores.ts por lotes, una sola vez por clase y
 * alumna (clave clase-nueva:<video>:<alumna>).
 *
 * Es el unico correo OPCIONAL que sale sin que la alumna haya hecho nada: por
 * eso lleva el enlace de baja visible en el pie (y la cabecera List-Unsubscribe
 * la agrega quien lo manda).
 *
 * "Ya está en tu biblioteca" y no "ya la podés ver": recien subida, Bunny puede
 * seguir codificando el video unos minutos. La ficha de la clase ya muestra
 * ese estado; el correo no promete lo que todavia no pasa.
 */
export function claseNueva(datos: {
  nombre?: string | null;
  titulo: string;
  urlClase: string;
  /** URL publica de la portada, o null (sin foto: el correo se arma igual). */
  portada?: string | null;
  /** "35 min". Opcional. */
  duracion?: string | null;
  urlBaja: string;
}): CorreoArmado {
  return armar(`Clase nueva: ${datos.titulo}`, {
    preheader: "Ya está en tu biblioteca. Cuando quieras, le damos.",
    etiqueta: "Clase nueva",
    titulo: "Subí una clase nueva",
    saludo: saludo(datos.nombre),
    parrafos: [
      `Ya está en tu biblioteca: **${datos.titulo}**. Hacela cuando puedas, a tu ritmo.`,
    ],
    imagen: datos.portada ? { url: datos.portada, alt: datos.titulo, enlace: datos.urlClase } : undefined,
    detalles: datos.duracion ? [{ etiqueta: "Duración", valor: datos.duracion }] : undefined,
    boton: { texto: "Ver la clase", url: datos.urlClase },
    nota: "Si la abrís apenas te llega este correo y el video todavía se está preparando, dale unos minutos y volvé a entrar.",
    motivo: "Recibiste este correo porque tenés una cuenta en Brunela Dance y esta clase está incluida en lo que podés ver.",
    baja: { texto: "No quiero más avisos de clases nuevas", url: datos.urlBaja },
  });
}

// ---------------------------------------------------------------------------

/**
 * Un anuncio del estudio, por mail (src/features/correos/anuncio.ts). El texto
 * es el que escribio Brunela tal cual: cada linea en blanco, un parrafo.
 */
export function anuncio(datos: {
  nombre?: string | null;
  titulo: string;
  contenido: string;
  urlEstudio: string;
  urlBaja: string;
}): CorreoArmado {
  const parrafos = datos.contenido.split(/\n\s*\n/).map((p) => p.replace(/\s*\n\s*/g, " ").trim()).filter(Boolean);
  return armar(datos.titulo, {
    preheader: parrafos[0]?.slice(0, 110) ?? "Un anuncio de Brunela",
    etiqueta: "Anuncio del estudio",
    titulo: datos.titulo,
    saludo: saludo(datos.nombre),
    parrafos: parrafos.length ? parrafos : [datos.titulo],
    boton: { texto: "Entrar al estudio", url: datos.urlEstudio },
    motivo: "Recibiste este correo porque tenés una cuenta en Brunela Dance y este anuncio es para tu plan.",
    baja: { texto: "No quiero más correos de novedades", url: datos.urlBaja },
  });
}

// ---------------------------------------------------------------------------

export interface NovedadParaVolver {
  titulo: string;
  /** URL PUBLICA de la foto subida (portadaPublicaDeClase), o null. */
  portada?: string | null;
}

/**
 * Invitacion a VOLVER al estudio, para una alumna que hoy no tiene acceso. La
 * manda Brunela a mano desde /admin/users (src/features/correos/volver-al-estudio.ts),
 * nunca sola, y como mucho una vez cada 14 dias por alumna.
 *
 * 🔴 PEDIDO EXPLICITO DE LA DUEÑA: es una invitacion, no una factura. NUNCA
 *    "pagá", "pagar", precios ni importes. tests/sistema/volver-al-estudio.test.ts
 *    revisa el HTML y el texto enteros (incluida la plantilla) buscando "pag",
 *    "precio" y "€".
 *
 * Es opcional como clase nueva: lleva el enlace de baja visible (y quien lo
 * manda agrega la cabecera List-Unsubscribe).
 */
export function volverAlEstudio(datos: {
  nombre?: string | null;
  /** Clases publicadas en los ultimos 30 dias. */
  clasesNuevas: number;
  /** Las mas recientes, hasta 3. */
  novedades: NovedadParaVolver[];
  urlVolver: string;
  urlBaja: string;
}): CorreoArmado {
  const n = Math.max(0, Math.floor(datos.clasesNuevas));
  const novedades = datos.novedades.slice(0, 3);
  const parrafos = [
    "Hace un tiempo que no te veo por el estudio y quería escribirte para contarte que **tu lugar sigue acá**, esperándote.",
  ];
  if (n > 0) {
    parrafos.push(
      n === 1
        ? "En el último mes subí **una clase nueva**, pensada para que la hagas a tu ritmo, desde casa."
        : `En el último mes subí **${n} clases nuevas**, pensadas para que las hagas a tu ritmo, desde casa.${novedades.length > 0 ? " Estas son las más recientes:" : ""}`,
    );
  } else {
    parrafos.push("Sigo preparando clases y planes de trabajo para que entrenes a tu ritmo, desde casa, con la misma dedicación de siempre.");
  }
  const cierre = "Cuando quieras volver, elegís cómo seguir y retomás donde lo dejaste: **tu progreso sigue guardado**.";

  return armar("Te guardé tu lugar en el estudio 💗", {
    preheader: n > 0 ? `Subí ${n === 1 ? "una clase nueva" : `${n} clases nuevas`} y me encantaría que vuelvas a bailar.` : "Me encantaría que vuelvas a bailar conmigo.",
    etiqueta: "Te extrañamos",
    titulo: "El estudio te está esperando",
    saludo: saludo(datos.nombre),
    parrafos: n > 0 && novedades.length > 0 ? parrafos : [...parrafos, cierre],
    galeria: n > 0 && novedades.length > 0 ? novedades.map((v) => ({ titulo: v.titulo, imagen: v.portada ?? null, enlace: datos.urlVolver })) : undefined,
    detalles: undefined,
    boton: { texto: "Volver al estudio", url: datos.urlVolver },
    nota: n > 0 && novedades.length > 0
      ? `${cierre} Y si algo no te convenció o necesitás algo distinto, respondé este correo: lo leo yo.`
      : "Si algo no te convenció o necesitás algo distinto, respondé este correo: lo leo yo.",
    motivo: MOTIVO_CUENTA,
    baja: { texto: "No quiero recibir más correos como este", url: datos.urlBaja },
  });
}
