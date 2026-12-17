import type Stripe from "stripe";

/**
 * Los PARAMETROS de las dos sesiones de pago, y nada mas.
 *
 * POR QUE ESTA SEPARADO DE crear-checkout.ts
 *   Es la parte que decide que se le manda a Stripe: modo, precio, prueba
 *   gratis, metadata, cupones y el texto legal. Aislada asi, sin base, sin
 *   sesion y sin alias de rutas, se puede probar entera (tests/sistema) y
 *   mandarla a Stripe de prueba desde un script suelto para confirmar que la
 *   acepta. Lo que va a la red vive en crear-checkout.ts.
 *
 * ⚠️ ESTO ES EL UNICO CAMINO QUE COBRA PLATA DE VERDAD. Antes estaba escrito
 *    dentro de las dos rutas de /api/stripe; se movio aca sin cambiar un solo
 *    campo para que el onboarding pueda cobrar con exactamente lo mismo. Si se
 *    toca algo, cambia para las tres entradas a la vez.
 */

export type Destinos = { successUrl: string; cancelUrl: string };

/** A donde vuelve desde /dashboard/plan (el camino de siempre). */
export function destinosSuscripcionPorDefecto(appUrl: string): Destinos {
  return {
    successUrl: `${appUrl}/dashboard/plan?success=Suscripcion%20activada`,
    cancelUrl: `${appUrl}/dashboard/plan?error=Pago%20cancelado`,
  };
}

/**
 * El texto reconoce la demora a proposito: Stripe redirige al instante y el
 * webhook puede tardar unos segundos en llegar. Prometer que ya estan
 * desbloqueadas y que no aparezcan es peor que avisar.
 */
export function destinosPackPorDefecto(appUrl: string): Destinos {
  return {
    successUrl: `${appUrl}/dashboard/library?success=${encodeURIComponent(
      "¡Listo! Ya es tuyo. Si no ves las clases nuevas todavía, recargá en unos segundos."
    )}`,
    cancelUrl: `${appUrl}/dashboard/plan?error=${encodeURIComponent("Compra cancelada")}`,
  };
}

/**
 * Consentimiento expreso para empezar ya y perder el desistimiento
 * (art. 103.m TRLGDCU). Va justo encima del boton de pagar: pulsarlo es el acto
 * expreso. Tiene que coincidir con el punto 7 de app/legal/condiciones/page.tsx.
 */
export const TEXTO_LEGAL_SUSCRIPCION =
  "Al confirmar aceptás las Condiciones de contratación (bruneladance.com/legal/condiciones). " +
  "Tenés 7 días de prueba gratis: si cancelás antes, no se cobra nada. " +
  "Pedís acceso inmediato al contenido digital y reconocés que, una vez empezado, perdés el derecho de desistimiento de 14 días.";

/** Para quien ya uso su prueba gratis: se cobra hoy, y el texto no promete otra cosa. */
export const TEXTO_LEGAL_SUSCRIPCION_SIN_PRUEBA =
  "Al confirmar aceptás las Condiciones de contratación (bruneladance.com/legal/condiciones). " +
  "Ya usaste tu prueba gratis: el primer cobro se hace hoy. " +
  "Pedís acceso inmediato al contenido digital y reconocés que, una vez empezado, perdés el derecho de desistimiento de 14 días.";

export const TEXTO_LEGAL_PACK =
  "Al pagar aceptás las Condiciones de contratación (bruneladance.com/legal/condiciones). " +
  "Pedís acceso inmediato a las clases del pack y reconocés que, una vez empezado, perdés el derecho de desistimiento de 14 días.";

/**
 * LA CASILLA (2026-12-17): Stripe la muestra SIN marcar y no deja pagar hasta
 * que se marca. La aceptacion queda guardada en cada pago de Stripe
 * (session.consent.terms_of_service), con fecha.
 *
 * ⚠️ Stripe exige tener cargada la direccion de las condiciones en su panel
 *    (Configuracion -> Datos publicos). Sin eso rechaza la sesion entera:
 *    crearSesionDePago (crear-checkout.ts) reintenta sin la casilla, para que
 *    un dato del panel no impida cobrar.
 *
 * Tiene que coincidir con los puntos 3 y 9 de app/legal/condiciones/page.tsx.
 */
export const TEXTO_CASILLA =
  "Leí y acepto las [Condiciones de contratación](https://bruneladance.com/legal/condiciones). " +
  "Entiendo que las clases son solo para mi uso personal: no puedo compartir mi cuenta ni descargar, grabar, copiar, publicar, vender o pasarle los videos a otra persona.";

const CASILLA = {
  consent_collection: { terms_of_service: "required" },
} satisfies Stripe.Checkout.SessionCreateParams;

/** Los mismos parametros sin la casilla. El texto junto al boton se mantiene. */
export function sinCasilla(p: Stripe.Checkout.SessionCreateParams): Stripe.Checkout.SessionCreateParams {
  const { consent_collection: _casilla, custom_text, ...resto } = p;
  return { ...resto, custom_text: { submit: custom_text?.submit } };
}

/** ¿Stripe rechazo la sesion porque falta la direccion de las condiciones? */
export function faltanCondicionesEnStripe(e: unknown) {
  return /terms of service/i.test(e instanceof Error ? e.message : "");
}

export function parametrosCheckoutSuscripcion(a: {
  userId: string;
  tier: "corps_de_ballet" | "solista" | "principal";
  priceId: string;
  trialDays: number;
  customerId: string;
  destinos: Destinos;
}): Stripe.Checkout.SessionCreateParams {
  return {
    mode: "subscription",
    customer: a.customerId,
    line_items: [{ price: a.priceId, quantity: 1 }],
    subscription_data: {
      // Stripe no acepta 0: sin prueba, el dato no se manda.
      ...(a.trialDays > 0 ? { trial_period_days: a.trialDays } : {}),
      // 🔴 De aca lo lee el webhook (customer.subscription.*). Sin esto, el
      //    pago entra y la alumna no recibe el plan: trampa 1 con otro disfraz.
      metadata: { user_id: a.userId, tier: a.tier },
    },
    metadata: { user_id: a.userId, tier: a.tier },
    success_url: a.destinos.successUrl,
    cancel_url: a.destinos.cancelUrl,
    allow_promotion_codes: true,
    ...CASILLA,
    custom_text: {
      submit: { message: a.trialDays > 0 ? TEXTO_LEGAL_SUSCRIPCION : TEXTO_LEGAL_SUSCRIPCION_SIN_PRUEBA },
      terms_of_service_acceptance: { message: TEXTO_CASILLA },
    },
  };
}

export function parametrosCheckoutPack(a: {
  userId: string;
  pack: { id: string; slug: string };
  priceId: string;
  customerId: string;
  destinos: Destinos;
  /**
   * Cupon de la oferta por tiempo limitado, si el pack esta en oferta
   * (src/features/studio/ofertas.ts). Stripe no deja combinar un descuento
   * con "agregar codigo promocional": con oferta, no hay campo de codigo.
   */
  cupon?: string | null;
  /** Hasta cuando se puede pagar (segundos). null = lo que Stripe ponga. */
  venceEn?: number | null;
}): Stripe.Checkout.SessionCreateParams {
  return {
    mode: "payment",
    ...(a.venceEn ? { expires_at: a.venceEn } : {}),
    ...(a.cupon ? { discounts: [{ coupon: a.cupon }] } : { allow_promotion_codes: true }),
    customer: a.customerId,
    line_items: [{ price: a.priceId, quantity: 1 }],
    // 🔴 En un pago unico NO hay objeto suscripcion: el webhook lo lee de la
    //    metadata de la SESION. Sin esto, el pago entra y nadie sabe de quien
    //    es ni que compro.
    metadata: {
      user_id: a.userId,
      pack_id: a.pack.id,
      pack_slug: a.pack.slug,
    },
    success_url: a.destinos.successUrl,
    cancel_url: a.destinos.cancelUrl,
    ...CASILLA,
    custom_text: {
      submit: { message: TEXTO_LEGAL_PACK },
      terms_of_service_acceptance: { message: TEXTO_CASILLA },
    },
  };
}
