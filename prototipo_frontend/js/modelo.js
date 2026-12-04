/* =============================================================================
 * Simulador de Colas Vehiculares CA-5 Sur — Motor del modelo (prototipo)
 * -----------------------------------------------------------------------------
 * Implementa EXACTAMENTE el modelo de la Propuesta G4:
 *   §3.1  M/M/c, llegadas Poisson, servicio exponencial, disciplina FIFO.
 *         UT = TLL / (NC × TS)        TE = LC / TLL (Ley de Little)
 *         TR = T_libre + TE           T_libre = 5.0 km / 50 km/h = 360 s
 *   §3.2  Carril reversible dinámico (NC por franja), retenciones por obra
 *         (TS = 0 durante TRET), pesados hasta 2.5× el tiempo de paso,
 *         microbloqueos de buses, lluvia (TS −15 % a −25 %), incidentes.
 *   §4    M/M/1: LC = UT² / (1 − UT)
 *         M/M/2: P0 = [1 + a + a² / (2(1 − UT))]⁻¹ ; LC = P0·a²·UT / [2(1 − UT)²]
 *         Retención: TR = T_libre + TE + TRET ;  ΔLC = TLL × (TRET / 60)
 *   §5    Diccionario de variables (siglas y rangos sin cambios).
 *   §6.2  Escenarios 1, 2 y 3.   §6.3  N = 30 réplicas, IC 95 %.
 *
 * En la arquitectura final este motor vive en el backend (FastAPI + SimPy).
 * Aquí se replica en JavaScript solo para visualizar el flujo en el navegador.
 * ========================================================================== */
(function (global) {
  'use strict';

  /* ----------------------------- Constantes ------------------------------ */
  const LONGITUD_TRAMO_KM = 5.0;   // Loarque – km 5
  const VELOCIDAD_LIBRE_KMH = 50;  // velocidad reglamentaria
  const T_LIBRE_S = (LONGITUD_TRAMO_KM / VELOCIDAD_LIBRE_KMH) * 3600; // 360 s

  /** Rangos operativos del Diccionario de Variables (§5). */
  const RANGOS = {
    TLL:  { min: 600,  max: 2400, step: 10, unidad: 'veh/h', nombre: 'Tasa de llegada promedio de vehículos' },
    TS:   { min: 1000, max: 1600, step: 10, unidad: 'veh/h', nombre: 'Tasa nominal de servicio por carril' },
    // Máximo 2: el carril existente + el reversible. El tercer carril solo existe en el puente
    // y no se puede simular (obras en todo el trayecto); el sentido capital→sur es solo decorativo.
    NC:   { min: 1,    max: 2,    step: 1,  unidad: 'carriles', nombre: 'Número de carriles habilitados en el sentido evaluado (existente + reversible)' },
    TRET: { min: 0,    max: 30,   step: 1,  unidad: 'min', nombre: 'Tiempo de retención obligatoria por obras viales' },
    // Mejora 2.1: ventana de paso libre entre retenciones (ciclo [TRET cierre, TPASO paso]).
    TPASO: { min: 5,   max: 60,   step: 5,  unidad: 'min', nombre: 'Tiempo de paso libre entre retenciones de obra' },
    PB:  { min: 0,    max: 30,   step: 1,  unidad: '%', nombre: 'Proporción de autobuses urbanos e interurbanos' },
    PP:   { min: 0,    max: 40,   step: 1,  unidad: '%', nombre: 'Proporción de vehículos pesados y camiones de carga' },
    TV:   { min: 30,   max: 120,  step: 5,  unidad: 's', nombre: 'Tiempo de verde asignado en intersecciones' },
  };

  /** Franjas de aforo definidas en §6.1 (segundos desde medianoche). */
  const FRANJAS = {
    pico:  { id: 'pico',  nombre: 'Hora pico matutina (5:30 – 8:00)', inicio: 5.5 * 3600, fin: 8 * 3600 },
    valle: { id: 'valle', nombre: 'Hora valle (11:00 – 13:00)',       inicio: 11 * 3600,  fin: 13 * 3600 },
  };

  /** Valores de referencia de los ejemplos de validación (§4). */
  const VALORES_REFERENCIA = Object.freeze({
    TLL: 900, TS: 1200, NC: 1, TRET: 20, TPASO: 20, PB: 0, PP: 0, TV: 60,
    IN: false, LLU: false, estrategia: 'normal', franja: 'pico', semilla: 2026,
  });

  /**
   * Datos que la Propuesta NO cuantificaba y que el equipo fijó como
   * parámetros de calibración editables (§6.1, aforo de campo pendiente).
   * La periodicidad de las retenciones ya NO vive aquí: ahora es la variable
   * de entrada TPASO (ver RANGOS), parte del ciclo [TRET cierre, TPASO paso].
   */
  const SUPUESTOS = Object.freeze({
    factorPesado: 2.5,        // §3.2 "hasta 2.5 veces el tiempo de paso"
    reduccionLluvia: 20,      // §3.2 15 % – 25 %; Escenario 3 usa 20 %
    microbloqueoBusS: 20,     // Mejora 2.3: media exponencial del microbloqueo de bus (s)
    probIncidenteHora: 0.30,  // Mejora 2.4: probabilidad p de incidente en hora pico
    despejeIncidenteMin: 15,  // Mejora 2.4: media exponencial del tiempo de despeje (min)
  });

  /**
   * Mejora 2.2 — Efecto del tiempo de verde TV (30 a 120 s).
   * Método DESACOPLADO: TV se captura en la UI y se registra en cada corrida,
   * pero por ahora NO modifica TS, para preservar las fórmulas de Kendall de
   * la propuesta aprobada (§4). Cuando el equipo defina una fórmula de ciclo
   * semafórico, basta con implementarla aquí; el resto del motor no cambia.
   * @param {number} TS tasa de servicio (veh/h) @param {number} TV verde (s)
   * @returns {number} TS sin alteración (identidad) en esta etapa
   */
  function aplicarFactorSemaforico(TS, TV) { // eslint-disable-line no-unused-vars
    return TS;
  }

  /* --------------------- Solución analítica (§3.1, §4) ------------------- */
  /**
   * @param {number} TLL veh/h  @param {number} TS veh/h por carril
   * @param {number} NC carriles @param {number} TRET minutos (0 si no aplica)
   */
  function analitico(TLL, TS, NC, TRET = 0) {
    const UT = TLL / (NC * TS);
    const r = {
      UT, NC, TLL, TS, TRET,
      aplicable: false, motivo: '', a: TLL / TS, P0: null, LC: null,
      TE_s: null, TR_min: null, TR_ret_min: null,
      T_libre_min: T_LIBRE_S / 60,
      deltaLC: TLL * (TRET / 60), // ΔLC = TLL × (TRET / 60)
    };
    if (NC !== 1 && NC !== 2) {
      r.motivo = 'La Propuesta define la solución analítica solo para NC = 1 (M/M/1) y NC = 2 (M/M/2).';
      return r;
    }
    if (UT >= 1) {
      r.motivo = 'UT ≥ 1: no existe régimen estacionario; la cola crece sin límite.';
      return r;
    }
    let LC;
    if (NC === 1) {
      LC = (UT * UT) / (1 - UT);                                  // M/M/1
    } else {
      const a = TLL / TS;
      const P0 = 1 / (1 + a + (a * a) / (2 * (1 - UT)));          // M/M/2
      LC = (P0 * a * a * UT) / (2 * Math.pow(1 - UT, 2));
      r.P0 = P0;
    }
    r.aplicable = true;
    r.LC = LC;
    r.TE_s = (LC / TLL) * 3600;                                     // Little
    r.TR_min = r.T_libre_min + r.TE_s / 60;                         // TR = T_libre + TE
    r.TR_ret_min = r.TR_min + TRET;                                 // TR = T_libre + TE + TRET
    return r;
  }

  /* --------------------------- Aleatoriedad ------------------------------ */
  /** Generador pseudoaleatorio reproducible (mulberry32) por semilla. */
  function crearRNG(semilla) {
    let a = (semilla >>> 0) || 1;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const exponencial = (rng, media) => -Math.log(1 - rng()) * media;

  /* ------------------------ Lista de eventos (heap) ---------------------- */
  class ListaEventos {
    constructor() { this.h = []; this.seq = 0; }
    get size() { return this.h.length; }
    peek() { return this.h[0]; }
    push(t, tipo, dato) {
      const e = { t, tipo, dato, s: this.seq++ };
      const h = this.h; h.push(e);
      let i = h.length - 1;
      while (i > 0) {
        const p = (i - 1) >> 1;
        if (this._menor(h[i], h[p])) { [h[i], h[p]] = [h[p], h[i]]; i = p; } else break;
      }
    }
    pop() {
      const h = this.h; const top = h[0]; const last = h.pop();
      if (h.length) {
        h[0] = last; let i = 0;
        for (;;) {
          const l = 2 * i + 1, r = l + 1; let m = i;
          if (l < h.length && this._menor(h[l], h[m])) m = l;
          if (r < h.length && this._menor(h[r], h[m])) m = r;
          if (m === i) break;
          [h[i], h[m]] = [h[m], h[i]]; i = m;
        }
      }
      return top;
    }
    _menor(a, b) { return a.t < b.t || (a.t === b.t && a.s < b.s); }
  }

  /* ---------------------- Patrón Strategy (Guía §2) ---------------------- */
  const enPicoMatutino = (seg) => seg >= 5.5 * 3600 && seg < 8 * 3600;

  const ESTRATEGIAS = {
    normal: {
      id: 'normal', nombre: 'Flujo normal',
      descripcion: 'NC configurado por el usuario, sin retenciones.',
      carriles: (sim) => sim.p.NC,
      usaRetencion: false,
    },
    reversible: {
      id: 'reversible', nombre: 'Carril reversible',
      descripcion: 'Pico matutino 5:30 – 8:00: NC = 2 en sentido sur → capital; fuera del pico vuelve al equilibrio (NC = 1).',
      carriles: (sim) => (enPicoMatutino(sim.franja.inicio) ? 2 : 1),
      usaRetencion: false,
    },
    retencion: {
      id: 'retencion', nombre: 'Retención por obra',
      descripcion: 'Paso reducido a un solo carril útil (NC = 1) con ventanas cíclicas de TS = 0 durante TRET.',
      carriles: () => 1,
      usaRetencion: true,
    },
  };

  /* ------------------------------ Utilidades ----------------------------- */
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  function normalizar(p) {
    const q = Object.assign({}, VALORES_REFERENCIA, p || {});
    for (const k of Object.keys(RANGOS)) {
      q[k] = clamp(Number(q[k]), RANGOS[k].min, RANGOS[k].max);
    }
    q.NC = Math.round(q.NC);
    q.IN = !!q.IN; q.LLU = !!q.LLU;
    if (!ESTRATEGIAS[q.estrategia]) q.estrategia = 'normal';
    if (!FRANJAS[q.franja]) q.franja = 'pico';
    q.semilla = Math.max(1, Math.floor(Number(q.semilla) || 1));
    const s = Object.assign({}, SUPUESTOS, p && p.supuestos ? p.supuestos : {});
    s.factorPesado = clamp(Number(s.factorPesado), 1, 2.5);
    s.reduccionLluvia = clamp(Number(s.reduccionLluvia), 15, 25);
    s.microbloqueoBusS = clamp(Number(s.microbloqueoBusS), 0, 300);
    s.probIncidenteHora = clamp(Number(s.probIncidenteHora), 0, 1);
    s.despejeIncidenteMin = clamp(Number(s.despejeIncidenteMin), 1, 120);
    q.supuestos = s;
    return q;
  }

  /* ===================== Simulación de eventos discretos ================= */
  /**
   * Estado (§5): NV (vehículos en el tramo), EC (estado de cada carril),
   * RE (reloj maestro, segundos transcurridos). Salidas: UT, LC, TE, TR.
   */
  class Simulacion {
    constructor(params) {
      this.p = normalizar(params);
      this.sup = this.p.supuestos;
      this.estrategia = ESTRATEGIAS[this.p.estrategia];
      this.franja = FRANJAS[this.p.franja];
      this.duracion = this.franja.fin - this.franja.inicio;
      this.rng = crearRNG(this.p.semilla);
      this.eventos = new ListaEventos();
      this.onEvento = null; // callback opcional (animación)

      this.RE = 0;                  // reloj maestro (s)
      this.cola = [];               // FIFO de vehículos en espera
      this.siguienteId = 1;
      this.NC = this.estrategia.carriles(this);
      this.reduccionLLU = this.p.LLU ? this.sup.reduccionLluvia / 100 : 0;
      // LLU contrae TS; TV pasa por el método desacoplado (hoy no altera TS).
      this.TSef = aplicarFactorSemaforico(this.p.TS * (1 - this.reduccionLLU), this.p.TV);
      this.TRET = this.estrategia.usaRetencion ? this.p.TRET : 0;

      this.carriles = [0, 1, 2].map((i) => ({
        id: i, habilitado: i < this.NC, bloqueado: false, vehiculo: null,
      }));
      this.retenido = false;
      this.ventanasRetencion = [];  // [{ini, fin, llegadas}]
      this.proximoCambioRetencion = null;
      this.incidentes = [];         // [{ini, fin, carril}]

      // Acumuladores estadísticos ponderados en el tiempo
      this.areaCola = 0; this.areaOcupados = 0; this.areaNV = 0;
      this.LCmax = 0; this.llegadas = 0; this.servidos = 0;
      this.sumaTE = 0; this.sumaTRET = 0; this.sumaServicio = 0;
      this.esperas = [];
      this.serie = []; this.proximaMuestra = 0; this.pasoMuestra = 30;
      this.porTipo = { liviano: 0, bus: 0, pesado: 0 };

      // Programación inicial
      this.eventos.push(exponencial(this.rng, 3600 / this.p.TLL), 'llegada');
      if (this.TRET > 0) {
        // Mejora 2.1: ciclo simétrico [TRET cierre, TPASO paso libre].
        // La corrida abre con el cierre (TS = 0) y alterna hasta el fin de la franja.
        this.eventos.push(0, 'ret_inicio');
        this.proximoCambioRetencion = 0;
      }
      if (this.p.IN) {
        // IN: en cada hora simulada ocurre un incidente con probabilidad p
        const horas = Math.ceil(this.duracion / 3600);
        for (let h = 0; h < horas; h++) {
          if (this.rng() < this.sup.probIncidenteHora) {
            const t = h * 3600 + this.rng() * 3600;
            if (t < this.duracion) this.eventos.push(t, 'inc_inicio');
          }
        }
      }
      this._muestrear();
    }

    get terminada() { return this.RE >= this.duracion; }
    get relojAbsoluto() { return this.franja.inicio + this.RE; }
    get NV() { return this.cola.length + this.ocupados(); }
    ocupados() { let n = 0; for (const c of this.carriles) if (c.vehiculo) n++; return n; }

    /** EC por carril: Libre / Ocupado / Retenido / Cerrado. */
    estadoCarriles() {
      return this.carriles.map((c) => {
        if (!c.habilitado) return 'Cerrado';
        if (c.vehiculo) return 'Ocupado';
        if (this.retenido || c.bloqueado) return 'Retenido';
        return 'Libre';
      });
    }

    _emitir(tipo, v) { if (this.onEvento) this.onEvento(tipo, v, this); }

    _acumular(hasta) {
      const dt = hasta - this.RE;
      if (dt <= 0) return;
      const q = this.cola.length, b = this.ocupados();
      this.areaCola += q * dt; this.areaOcupados += b * dt; this.areaNV += (q + b) * dt;
      this.RE = hasta;
    }

    _muestrear() {
      while (this.proximaMuestra <= this.RE + 1e-9) {
        this.serie.push({ t: this.proximaMuestra, cola: this.cola.length, nv: this.NV, retenido: this.retenido });
        this.proximaMuestra += this.pasoMuestra;
      }
    }

    _nuevoVehiculo() {
      const u = this.rng();
      const pp = this.p.PP / 100, pb = this.p.PB / 100;
      const tipo = u < pp ? 'pesado' : u < pp + pb ? 'bus' : 'liviano';
      return { id: this.siguienteId++, tipo, ta: this.RE, ts: null, tf: null, carril: null, servicio: 0, TE: 0, TRETi: 0 };
    }

    /** Tiempo de servicio: exponencial(1/TS) con heterogeneidad vehicular (§3.2). */
    _tiempoServicio(v) {
      let s = exponencial(this.rng, 3600 / this.TSef);
      if (v.tipo === 'pesado') s *= this.sup.factorPesado;
      if (v.tipo === 'bus' && this.sup.microbloqueoBusS > 0) s += exponencial(this.rng, this.sup.microbloqueoBusS);
      return s;
    }

    /** Parte del intervalo [a, b] que coincide con ventanas de retención (TS = 0). */
    _solapeRetencion(a, b) {
      let total = 0;
      for (const w of this.ventanasRetencion) {
        const fin = w.fin == null ? b : w.fin;
        const s = Math.max(a, w.ini), e = Math.min(b, fin);
        if (e > s) total += e - s;
      }
      return total;
    }

    _intentarServicio() {
      if (this.retenido) return;
      for (const c of this.carriles) {
        if (!this.cola.length) return;
        if (!c.habilitado || c.bloqueado || c.vehiculo) continue;
        const v = this.cola.shift(); // FIFO
        v.ts = this.RE; v.carril = c.id;
        const espera = v.ts - v.ta;
        v.TRETi = this._solapeRetencion(v.ta, v.ts);
        v.TE = espera - v.TRETi;
        v.servicio = this._tiempoServicio(v);
        c.vehiculo = v;
        this.servidos++; this.sumaTE += v.TE; this.sumaTRET += v.TRETi;
        this.sumaServicio += v.servicio;
        this.esperas.push(espera);
        this.eventos.push(this.RE + v.servicio, 'fin_servicio', c.id);
        this._emitir('inicio_servicio', v);
      }
    }

    _procesar(e) {
      switch (e.tipo) {
        case 'llegada': {
          const v = this._nuevoVehiculo();
          this.llegadas++; this.porTipo[v.tipo]++;
          const w = this.ventanasRetencion[this.ventanasRetencion.length - 1];
          if (w && w.fin == null) w.llegadas++;
          this.cola.push(v);
          if (this.cola.length > this.LCmax) this.LCmax = this.cola.length;
          this._emitir('llegada', v);
          const prox = this.RE + exponencial(this.rng, 3600 / this.p.TLL);
          if (prox < this.duracion) this.eventos.push(prox, 'llegada');
          this._intentarServicio();
          break;
        }
        case 'fin_servicio': {
          const c = this.carriles[e.dato];
          const v = c.vehiculo; c.vehiculo = null;
          if (v) { v.tf = this.RE; this._emitir('fin_servicio', v); }
          this._intentarServicio();
          break;
        }
        case 'ret_inicio': {
          this.retenido = true;
          this.ventanasRetencion.push({ ini: this.RE, fin: null, llegadas: 0 });
          const fin = this.RE + this.TRET * 60;
          this.eventos.push(fin, 'ret_fin');
          this.proximoCambioRetencion = fin;
          this._emitir('ret_inicio', null);
          break;
        }
        case 'ret_fin': {
          this.retenido = false;
          const w = this.ventanasRetencion[this.ventanasRetencion.length - 1];
          if (w) w.fin = this.RE;
          const prox = this.RE + this.p.TPASO * 60; // ventana de paso libre
          this.eventos.push(prox, 'ret_inicio');
          this.proximoCambioRetencion = prox;
          this._emitir('ret_fin', null);
          this._intentarServicio();
          break;
        }
        case 'inc_inicio': {
          const libres = this.carriles.filter((c) => c.habilitado && !c.bloqueado);
          if (!libres.length) break;
          const c = libres[Math.floor(this.rng() * libres.length)];
          c.bloqueado = true;
          const fin = this.RE + exponencial(this.rng, this.sup.despejeIncidenteMin * 60);
          this.incidentes.push({ ini: this.RE, fin, carril: c.id });
          this.eventos.push(fin, 'inc_fin', c.id);
          this._emitir('inc_inicio', { carril: c.id });
          break;
        }
        case 'inc_fin': {
          this.carriles[e.dato].bloqueado = false;
          this._emitir('inc_fin', { carril: e.dato });
          this._intentarServicio();
          break;
        }
      }
    }

    /** Avanza el reloj RE procesando todos los eventos con t ≤ objetivo. */
    avanzarHasta(objetivo) {
      objetivo = Math.min(objetivo, this.duracion);
      while (this.eventos.size && this.eventos.peek().t <= objetivo) {
        const e = this.eventos.pop();
        this._acumular(e.t);
        this._muestrear();
        this._procesar(e);
      }
      this._acumular(objetivo);
      this._muestrear();
      return this.terminada;
    }

    ejecutarCompleta() { this.avanzarHasta(this.duracion); return this.resultados(); }

    /** Métricas de salida (§5) con la formulación de la Propuesta. */
    resultados() {
      const T = Math.max(this.RE, 1e-9);
      const n = this.servidos;
      const TE_s = n ? this.sumaTE / n : 0;
      const TRET_s = n ? this.sumaTRET / n : 0;
      const ventanas = this.ventanasRetencion.filter((w) => w.fin != null);
      const deltaObs = ventanas.length ? ventanas.reduce((s, w) => s + w.llegadas, 0) / ventanas.length : null;
      return {
        UT: this.areaOcupados / (this.NC * T),          // ocupación promedio
        UT_teorico: this.p.TLL / (this.NC * this.TSef), // UT = TLL / (NC × TS)
        LC: this.areaCola / T,                          // longitud promedio de cola
        LCmax: this.LCmax,                              // longitud máxima
        TE_s,                                           // espera media en fila
        TRET_s,                                         // tiempo medio retenido (TS = 0)
        TR_min: (T_LIBRE_S + TE_s + TRET_s) / 60,       // TR = T_libre + TE (+ TRET)
        NV_medio: this.areaNV / T,
        llegadas: this.llegadas, servidos: n, enColaFinal: this.cola.length,
        deltaLC_teorico: this.p.TLL * (this.TRET / 60),
        deltaLC_observado: deltaObs,
        ventanasRetencion: ventanas.length,
        incidentes: this.incidentes.length,
        NC: this.NC, TSef: this.TSef, TRET: this.TRET,
        porTipo: Object.assign({}, this.porTipo),
        duracion_s: T,
      };
    }
  }

  /* ------------------------ Réplicas e IC 95 % (§6.3) -------------------- */
  const T95 = [12.706, 4.303, 3.182, 2.776, 2.571, 2.447, 2.365, 2.306, 2.262, 2.228,
    2.201, 2.179, 2.160, 2.145, 2.131, 2.120, 2.110, 2.101, 2.093, 2.086,
    2.080, 2.074, 2.069, 2.064, 2.060, 2.056, 2.052, 2.048, 2.045, 2.042];
  const tStudent95 = (gl) => (gl >= 1 && gl <= 30 ? T95[gl - 1] : 1.96);

  function estadistica(xs) {
    const n = xs.length;
    const media = xs.reduce((a, b) => a + b, 0) / n;
    const sd = n > 1 ? Math.sqrt(xs.reduce((a, x) => a + (x - media) ** 2, 0) / (n - 1)) : 0;
    const h = tStudent95(n - 1) * sd / Math.sqrt(n);
    return { media, sd, h, ic: [media - h, media + h], n };
  }

  function ejecutarReplicas(params, N = 30) {
    const base = normalizar(params);
    const muestras = [];
    for (let i = 0; i < N; i++) {
      const sim = new Simulacion(Object.assign({}, base, { semilla: base.semilla + i * 7919 }));
      muestras.push(sim.ejecutarCompleta());
    }
    const campo = (k) => estadistica(muestras.map((m) => m[k]));
    return {
      N, params: base, muestras,
      resumen: {
        UT: campo('UT'), LC: campo('LC'), LCmax: campo('LCmax'),
        TE_s: campo('TE_s'), TRET_s: campo('TRET_s'), TR_min: campo('TR_min'),
      },
    };
  }

  /* --------------------------- Escenarios (§6.2) ------------------------- */
  // Mejora 2.5: los tres escenarios comparten la misma demanda base
  // (TLL = 900 veh/h, TS = 1,200 veh/h) para que sean comparables.
  const base = { TLL: 900, TS: 1200, TPASO: 20, PB: 0, PP: 0, TV: 60, IN: false, LLU: false, franja: 'pico', semilla: 2026 };
  const ESCENARIOS = [
    {
      id: 1, color: '#EF4444', corto: 'Esc. 1 · Obra',
      nombre: 'Escenario 1 · Situación actual en obra con retenciones',
      descripcion: 'Línea base crítica: NC = 1 carril útil hacia la capital en hora pico, ciclo de retenciones TRET = 20 min (TS = 0) y TPASO = 20 min de paso libre.',
      params: Object.assign({}, base, { NC: 1, TRET: 20, estrategia: 'retencion' }),
    },
    {
      id: 2, color: '#F59E0B', corto: 'Esc. 2 · Reversible',
      nombre: 'Escenario 2 · Carril reversible sin cierres de obra',
      descripcion: 'Gestión optimizada: NC = 2 carriles en sentido preponderante matutino, sin interrupciones (TRET = 0).',
      params: Object.assign({}, base, { NC: 2, TRET: 0, estrategia: 'reversible' }),
    },
    {
      id: 3, color: '#8B5CF6', corto: 'Esc. 3 · Adverso',
      nombre: 'Escenario 3 · Condiciones adversas',
      descripcion: 'Lluvia intensa (LLU = Sí, TS −20 %), PP = 30 % de pesados en pendiente e incidentes (IN = Sí).',
      params: Object.assign({}, base, { NC: 1, TRET: 0, LLU: true, PP: 30, IN: true, estrategia: 'normal', supuestos: { reduccionLluvia: 20 } }),
    },
  ];

  const VALIDACION = [
    { id: 'ej1', nombre: 'Ejemplo 1 · NC = 1 (M/M/1)', params: Object.assign({}, base, { NC: 1, TRET: 0, estrategia: 'normal' }),
      esperado: { UT: 0.75, LC: 2.25, TE_s: 9.00, TR_min: 6.15 } },
    { id: 'ej2', nombre: 'Ejemplo 2 · NC = 2 (M/M/2)', params: Object.assign({}, base, { NC: 2, TRET: 0, estrategia: 'normal' }),
      esperado: { UT: 0.375, LC: 0.1227, TE_s: 0.49, TR_min: 6.0082 } },
  ];

  global.SimModelo = {
    T_LIBRE_S, LONGITUD_TRAMO_KM, VELOCIDAD_LIBRE_KMH,
    RANGOS, FRANJAS, VALORES_REFERENCIA, SUPUESTOS, ESTRATEGIAS, ESCENARIOS, VALIDACION,
    analitico, aplicarFactorSemaforico, Simulacion, ejecutarReplicas, estadistica, normalizar, crearRNG,
  };
})(window);
