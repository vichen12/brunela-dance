"use client";

import { useEffect, useState } from "react";
import { useFormStatus } from "react-dom";

/** Despues de esto, el boton deja de esperar en silencio y ofrece recargar. */
const DEMASIADO_MS = 25_000;

/**
 * Boton de envio que avisa que esta trabajando.
 *
 * POR QUE useFormStatus Y NO useTransition
 *   Estos formularios usan `<form action={serverAction}>`. useFormStatus lee el
 *   estado del formulario padre sin que la action cambie ni una linea y sin
 *   convertir la pagina en cliente. useTransition obligaria a envolver cada
 *   envio a mano en los 45 formularios.
 *
 *   La unica regla es que este componente tiene que estar DENTRO del <form>:
 *   el hook lee el contexto del formulario que lo contiene. Puesto afuera
 *   devuelve pending=false para siempre y no avisa nunca -- falla en silencio.
 *
 * POR QUE IMPORTA
 *   Sin esto, entre que se hace clic y que el servidor contesta no pasa
 *   absolutamente nada en pantalla. Con una conexion lenta eso se lee como que
 *   el boton no anduvo, y la reaccion natural es volver a apretarlo: dos salas
 *   creadas, dos anuncios publicados.
 *
 *   `disabled` mientras esta pendiente es la mitad importante de este
 *   componente, no un detalle estetico.
 */
export function BotonEnviar({
  children,
  pendingLabel,
  style,
  className,
  formAction,
  name,
  value,
  disabled,
  title,
  confirmar,
}: {
  children: React.ReactNode;
  /** Que decir mientras trabaja. Por defecto, "Guardando...". */
  pendingLabel?: string;
  style?: React.CSSProperties;
  className?: string;
  /**
   * Otra action distinta a la del <form>. Es como estan hechos los botones de
   * ELIMINAR: el formulario guarda y el boton borra. `useFormStatus` igual
   * reporta pendiente, porque el estado es del formulario y no del boton.
   */
  formAction?: (formData: FormData) => void | Promise<void>;
  name?: string;
  value?: string;
  /**
   * Deshabilitado por el LLAMADOR, no por estar enviando. Se suma al de
   * `pending`: un boton que ya estaba apagado no se enciende por terminar un
   * envio ajeno del mismo formulario.
   */
  disabled?: boolean;
  /** Ayuda al pasar el mouse. */
  title?: string;
  /**
   * Pregunta antes de enviar. Para lo que no se deshace (borrar): un clic de
   * mas no puede llevarse una categoria o un documento.
   */
  confirmar?: string;
}) {
  const { pending } = useFormStatus();
  const [tarda, setTarda] = useState(false);
  useEffect(() => {
    if (!pending) { setTarda(false); return; }
    const t = window.setTimeout(() => setTarda(true), DEMASIADO_MS);
    return () => window.clearTimeout(t);
  }, [pending]);

  if (pending && tarda) {
    return (
      <button type="button" className={className} style={style} onClick={() => window.location.reload()}>
        Está tardando: recargar
      </button>
    );
  }

  return (
    <button
      type="submit"
      disabled={pending || disabled}
      className={className}
      formAction={formAction}
      // Hace otra cosa que guardar: no puede frenarlo un campo sin completar.
      formNoValidate={formAction ? true : undefined}
      name={name}
      value={value}
      title={title}
      onClick={confirmar ? (e) => { if (!window.confirm(confirmar)) e.preventDefault(); } : undefined}
      style={{
        cursor: pending ? "progress" : disabled ? "default" : "pointer",
        opacity: pending ? 0.65 : 1,
        transition: "opacity 140ms ease",
        ...style,
      }}
    >
      {pending ? (pendingLabel ?? "Guardando…") : children}
    </button>
  );
}
