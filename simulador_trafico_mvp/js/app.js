/* =============================================================================
 * Simulador de Colas Vehiculares CA-5 Sur — Coordinador Principal (app.js)
 * Conecta UI, Controles, Animador Canvas, Motor de Colas y Persistencia SQLite.
 * ========================================================================== */

(function () {
  'use strict';

  // Repositorio Mock SQLite / LocalStorage
  const DB_KEY = 'sim_ca5_sur_corridas_sqlite';
  const RepoCorridas = {
    obtenerTodas: function () {
      try {
        const raw = localStorage.getItem(DB_KEY);
        return raw ? JSON.parse(raw) : [];
      } catch (e) {
        console.error('Error al leer SQLite LocalStorage', e);
        return [];
      }
    },
    guardar: function (registro) {
      const lista = this.obtenerTodas();
      registro.id = Date.now();
      registro.fecha = new Date().toLocaleString('es-HN');
      lista.unshift(registro);
      try {
        localStorage.setItem(DB_KEY, JSON.stringify(lista.slice(0, 50)));
      } catch (e) {
        console.error('Error al guardar en SQLite LocalStorage', e);
      }
      return registro;
    },
    eliminar: function (id) {
      let lista = this.obtenerTodas();
      lista = lista.filter(item => item.id !== id);
      localStorage.setItem(DB_KEY, JSON.stringify(lista));
    },
    limpiar: function () {
      localStorage.removeItem(DB_KEY);
    }
  };

  // Estado global de la aplicación
  const App = {
    sim: null,
    animador: null,
    enEjecucion: false,
    enPausa: false,
    velocidad: 5, // multiplicador de tiempo simulado
    ultimoFrameTime: 0,
    intervaloMuestraGrafica: 0,
    parametros: Object.assign({}, SimModelo.VALORES_REFERENCIA),

    // Elementos del DOM
    dom: {},

    init: function () {
      this.cacheDom();
      this.bindEvents();
      this.initCanvas();
      this.restablecerParametros();
      this.actualizarTablasAnaliticas();
      this.renderHistorial();
      this.iniciarLoopAnimacion();
      this.renderMath(document.body);
    },

    /** Dibuja con KaTeX las fórmulas LaTeX \( ... \) y \[ ... \] dentro de un elemento. */
    renderMath: function (el) {
      if (!el || typeof renderMathInElement !== 'function') return;
      renderMathInElement(el, {
        delimiters: [
          { left: '\\[', right: '\\]', display: true },
          { left: '\\(', right: '\\)', display: false }
        ],
        throwOnError: false
      });
    },

    cacheDom: function () {
      this.dom.canvas = document.getElementById('canvasCarretera');
      this.dom.chartCola = document.getElementById('chartColaTiempo');
      this.dom.chartComparativoTE = document.getElementById('chartComparativoTE');
      this.dom.chartComparativoTR = document.getElementById('chartComparativoTR');

      // Botones del kit de componentes UI
      this.dom.btnIniciar = document.getElementById('btnIniciarSimulacion');
      this.dom.btnReversible = document.getElementById('btnCarrilReversible');
      this.dom.btnRetencion = document.getElementById('btnRetencionObra');
      this.dom.btnGuardar = document.getElementById('btnGuardarSqlite');
      this.dom.btnComparar = document.getElementById('btnCompararEscenarios');
      this.dom.btnRestablecer = document.getElementById('btnRestablecer');

      // Entradas y sliders
      this.dom.inputTLL = document.getElementById('inputTLL');
      this.dom.inputTS = document.getElementById('inputTS');
      this.dom.inputNC = document.getElementById('inputNC');
      this.dom.inputTRET = document.getElementById('inputTRET');
      this.dom.inputTPASO = document.getElementById('inputTPASO');
      this.dom.panelAnaliticoActual = document.getElementById('panelAnaliticoActual');
      this.dom.inputPB = document.getElementById('inputPB');
      this.dom.inputPP = document.getElementById('inputPP');
      this.dom.inputTV = document.getElementById('inputTV');
      this.dom.switchIN = document.getElementById('switchIN');
      this.dom.switchLLU = document.getElementById('switchLLU');
      this.dom.selectFranja = document.getElementById('selectFranja');

      // Displays de valores
      this.dom.valTLL = document.getElementById('valTLL');
      this.dom.valTS = document.getElementById('valTS');
      this.dom.valNC = document.getElementById('valNC');
      this.dom.valTRET = document.getElementById('valTRET');
      this.dom.valTPASO = document.getElementById('valTPASO');
      this.dom.valPB = document.getElementById('valPB');
      this.dom.valPP = document.getElementById('valPP');
      this.dom.valTV = document.getElementById('valTV');

      // KPIs
      this.dom.kpiUT = document.getElementById('kpiUT');
      this.dom.kpiLC = document.getElementById('kpiLC');
      this.dom.kpiLCmax = document.getElementById('kpiLCmax');
      this.dom.kpiTE = document.getElementById('kpiTE');
      this.dom.kpiTR = document.getElementById('kpiTR');
      this.dom.tagStatusUT = document.getElementById('tagStatusUT');
      this.dom.relojDigital = document.getElementById('relojDigital');
      this.dom.relojFranja = document.getElementById('relojFranja');
      this.dom.simStatusText = document.getElementById('simStatusText');
      this.dom.alertEstabilidad = document.getElementById('alertEstabilidad');

      // Navegación
      this.dom.tabs = document.querySelectorAll('.nav-tab-btn');
      this.dom.tabContenidos = document.querySelectorAll('.tab-contenido');
      this.dom.speedButtons = document.querySelectorAll('.btn-speed');
      this.dom.tablaHistorialBody = document.getElementById('tablaHistorialBody');
    },

    navegarA: function (tabId) {
      this.dom.tabs.forEach(t => t.classList.remove('activo'));
      this.dom.tabContenidos.forEach(c => c.classList.remove('activo'));
      const activeTabBtn = document.querySelector(`.nav-tab-btn[data-tab="${tabId}"]`);
      if (activeTabBtn) activeTabBtn.classList.add('activo');
      const target = document.getElementById(tabId);
      if (target) {
        target.classList.add('activo');
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
      if (tabId === 'tabAnalitica') {
        this.actualizarNotaNC();
      }
      if (tabId === 'tabComparador') {
        this.ejecutarComparativaEscenarios();
      }
      if (tabId === 'tabSimulador' && !this.enEjecucion) {
        this.iniciarSimulacion();
      }
    },

    bindEvents: function () {
      const self = this;

      // Navegación por pestañas
      this.dom.tabs.forEach(tab => {
        tab.addEventListener('click', function () {
          self.navegarA(this.dataset.tab);
        });
      });

      // Controles de velocidad
      this.dom.speedButtons.forEach(btn => {
        btn.addEventListener('click', function () {
          self.dom.speedButtons.forEach(b => b.classList.remove('activo'));
          this.classList.add('activo');
          self.velocidad = parseFloat(this.dataset.speed);
        });
      });

      // Inputs reactivos
      const inputs = [
        { el: this.dom.inputTLL, val: this.dom.valTLL, prop: 'TLL', unit: ' veh/h' },
        { el: this.dom.inputTS, val: this.dom.valTS, prop: 'TS', unit: ' veh/h' },
        { el: this.dom.inputNC, val: this.dom.valNC, prop: 'NC', unit: ' carriles' },
        { el: this.dom.inputTRET, val: this.dom.valTRET, prop: 'TRET', unit: ' min' },
        { el: this.dom.inputTPASO, val: this.dom.valTPASO, prop: 'TPASO', unit: ' min' },
        { el: this.dom.inputPB, val: this.dom.valPB, prop: 'PB', unit: ' %' },
        { el: this.dom.inputPP, val: this.dom.valPP, prop: 'PP', unit: ' %' },
        { el: this.dom.inputTV, val: this.dom.valTV, prop: 'TV', unit: ' s' }
      ];

      inputs.forEach(item => {
        item.el.addEventListener('input', function () {
          item.val.textContent = this.value + item.unit;
          self.parametros[item.prop] = parseFloat(this.value);
          self.actualizarNotaNC();
          self.verificarEstabilidadVial();
          self.actualizarEscenaAnimador();
        });
      });

      this.dom.switchIN.addEventListener('change', function () {
        self.parametros.IN = this.checked;
      });

      this.dom.switchLLU.addEventListener('change', function () {
        self.parametros.LLU = this.checked;
        self.actualizarEscenaAnimador();
      });

      this.dom.selectFranja.addEventListener('change', function () {
        self.parametros.franja = this.value;
        self.actualizarEscenaAnimador();
      });

      // Botón: Iniciar / Pausar Simulación
      this.dom.btnIniciar.addEventListener('click', function () {
        if (!self.enEjecucion) {
          self.iniciarSimulacion();
        } else {
          self.togglePausa();
        }
      });

      // Botón: Carril Reversible (Estrategia)
      this.dom.btnReversible.addEventListener('click', function () {
        if (self.parametros.estrategia === 'reversible') {
          self.parametros.estrategia = 'normal';
          self.dom.btnReversible.classList.remove('active-strategy');
        } else {
          self.parametros.estrategia = 'reversible';
          self.parametros.NC = 2;
          self.dom.inputNC.value = 2;
          self.dom.valNC.textContent = '2 carriles';
          self.actualizarNotaNC();
          self.dom.btnReversible.classList.add('active-strategy');
          self.dom.btnRetencion.classList.remove('active-strategy');
        }
        self.verificarEstabilidadVial();
        self.actualizarEscenaAnimador();
        if (self.enEjecucion) self.reiniciarSimulacionConParametros();
      });

      // Botón: Retención por Obra (Estrategia)
      this.dom.btnRetencion.addEventListener('click', function () {
        if (self.parametros.estrategia === 'retencion') {
          self.parametros.estrategia = 'normal';
          self.dom.btnRetencion.classList.remove('active-strategy');
        } else {
          self.parametros.estrategia = 'retencion';
          self.parametros.NC = 1;
          self.dom.inputNC.value = 1;
          self.dom.valNC.textContent = '1 carriles';
          self.parametros.TRET = 20;
          self.dom.inputTRET.value = 20;
          self.dom.valTRET.textContent = '20 min';
          self.parametros.TPASO = 20;
          self.dom.inputTPASO.value = 20;
          self.dom.valTPASO.textContent = '20 min';
          self.actualizarNotaNC();
          self.dom.btnRetencion.classList.add('active-strategy');
          self.dom.btnReversible.classList.remove('active-strategy');
        }
        self.verificarEstabilidadVial();
        self.actualizarEscenaAnimador();
        if (self.enEjecucion) self.reiniciarSimulacionConParametros();
      });

      // Botón: Guardar en Base de Datos SQLite
      this.dom.btnGuardar.addEventListener('click', function () {
        self.guardarCorridaSQLite();
      });

      // Botón: Comparar Escenarios
      this.dom.btnComparar.addEventListener('click', function () {
        const tabBtn = document.querySelector('[data-tab="tabComparador"]');
        if (tabBtn) tabBtn.click();
      });

      // Botón: Restablecer Parámetros
      this.dom.btnRestablecer.addEventListener('click', function () {
        self.restablecerParametros();
      });

      // Ejecutar escenarios desde las tarjetas
      document.querySelectorAll('.btn-ejecutar-escenario').forEach(btn => {
        btn.addEventListener('click', function () {
          const escId = parseInt(this.dataset.escenario);
          self.cargarPresetEscenario(escId);
        });
      });

      // Limpiar historial
      const btnLimpiarHist = document.getElementById('btnLimpiarHistorial');
      if (btnLimpiarHist) {
        btnLimpiarHist.addEventListener('click', function () {
          if (confirm('¿Deseas vaciar la bitácora de corridas SQLite?')) {
            RepoCorridas.limpiar();
            self.renderHistorial();
          }
        });
      }

      // Exportar historial JSON
      const btnExportarJson = document.getElementById('btnExportarJson');
      if (btnExportarJson) {
        btnExportarJson.addEventListener('click', function () {
          const data = RepoCorridas.obtenerTodas();
          const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `corridas_ca5_sur_${Date.now()}.json`;
          a.click();
        });
      }
    },

    initCanvas: function () {
      this.animador = new Animador(this.dom.canvas);
      this.actualizarEscenaAnimador();
    },

    actualizarEscenaAnimador: function () {
      if (!this.animador) return;
      this.animador.configurarEscena({
        franja: this.parametros.franja,
        lluvia: this.parametros.LLU,
        estrategia: this.parametros.estrategia,
        NC: this.parametros.NC
      });
    },

    restablecerParametros: function () {
      this.parametros = Object.assign({}, SimModelo.VALORES_REFERENCIA);
      this.dom.inputTLL.value = this.parametros.TLL;
      this.dom.valTLL.textContent = this.parametros.TLL + ' veh/h';

      this.dom.inputTS.value = this.parametros.TS;
      this.dom.valTS.textContent = this.parametros.TS + ' veh/h';

      this.dom.inputNC.value = this.parametros.NC;
      this.dom.valNC.textContent = this.parametros.NC + ' carriles';

      this.dom.inputTRET.value = this.parametros.TRET;
      this.dom.valTRET.textContent = this.parametros.TRET + ' min';

      this.dom.inputTPASO.value = this.parametros.TPASO;
      this.dom.valTPASO.textContent = this.parametros.TPASO + ' min';

      this.dom.inputPB.value = this.parametros.PB;
      this.dom.valPB.textContent = this.parametros.PB + ' %';

      this.dom.inputPP.value = this.parametros.PP;
      this.dom.valPP.textContent = this.parametros.PP + ' %';

      this.dom.inputTV.value = this.parametros.TV;
      this.dom.valTV.textContent = this.parametros.TV + ' s';

      this.dom.switchIN.checked = this.parametros.IN;
      this.dom.switchLLU.checked = this.parametros.LLU;
      this.dom.selectFranja.value = this.parametros.franja;

      this.dom.btnReversible.classList.remove('active-strategy');
      this.dom.btnRetencion.classList.remove('active-strategy');

      this.actualizarNotaNC();
      this.verificarEstabilidadVial();
      this.actualizarEscenaAnimador();

      if (this.enEjecucion) {
        this.reiniciarSimulacionConParametros();
      }
    },

    cargarPresetEscenario: function (escId) {
      const esc = SimModelo.ESCENARIOS.find(e => e.id === escId);
      if (!esc) return;
      this.parametros = Object.assign({}, esc.params);

      this.dom.inputTLL.value = this.parametros.TLL;
      this.dom.valTLL.textContent = this.parametros.TLL + ' veh/h';
      this.dom.inputTS.value = this.parametros.TS;
      this.dom.valTS.textContent = this.parametros.TS + ' veh/h';
      this.dom.inputNC.value = this.parametros.NC;
      this.dom.valNC.textContent = this.parametros.NC + ' carriles';
      this.dom.inputTRET.value = this.parametros.TRET;
      this.dom.valTRET.textContent = this.parametros.TRET + ' min';
      this.dom.inputTPASO.value = this.parametros.TPASO;
      this.dom.valTPASO.textContent = this.parametros.TPASO + ' min';
      this.dom.inputPB.value = this.parametros.PB;
      this.dom.valPB.textContent = this.parametros.PB + ' %';
      this.dom.inputPP.value = this.parametros.PP;
      this.dom.valPP.textContent = this.parametros.PP + ' %';
      this.dom.inputTV.value = this.parametros.TV;
      this.dom.valTV.textContent = this.parametros.TV + ' s';
      this.dom.switchIN.checked = this.parametros.IN;
      this.dom.switchLLU.checked = this.parametros.LLU;

      if (this.parametros.estrategia === 'reversible') {
        this.dom.btnReversible.classList.add('active-strategy');
        this.dom.btnRetencion.classList.remove('active-strategy');
      } else if (this.parametros.estrategia === 'retencion') {
        this.dom.btnRetencion.classList.add('active-strategy');
        this.dom.btnReversible.classList.remove('active-strategy');
      } else {
        this.dom.btnReversible.classList.remove('active-strategy');
        this.dom.btnRetencion.classList.remove('active-strategy');
      }

      this.actualizarNotaNC();
      this.verificarEstabilidadVial();
      this.actualizarEscenaAnimador();

      // Volver a pestaña 1 y arrancar
      const tab1 = document.querySelector('[data-tab="tabSimulador"]');
      if (tab1) tab1.click();
      this.iniciarSimulacion();
    },

    verificarEstabilidadVial: function () {
      const p = this.parametros;
      const reduccion = p.LLU ? 0.20 : 0;
      const TSef = p.TS * (1 - reduccion);
      // Con retenciones, la capacidad media se reduce por el ciclo [TRET cierre, TPASO paso]
      const conCiclo = p.estrategia === 'retencion' && p.TRET > 0;
      const factorCiclo = conCiclo ? p.TPASO / (p.TRET + p.TPASO) : 1;
      const UT = p.TLL / (p.NC * TSef * factorCiclo);

      if (UT >= 1.0) {
        this.dom.alertEstabilidad.style.display = 'block';
        const nota = conCiclo ? ' (considera el ciclo de retenciones: capacidad media \\(\\times\\ ' + factorCiclo.toFixed(2) + '\\))' : '';
        this.dom.alertEstabilidad.innerHTML = `⚠️ <strong>Régimen inestable (\\(\\mathit{UT} = ${(UT * 100).toFixed(1)}\\% \\geq 100\\%\\)):</strong> La tasa de llegada supera la capacidad de despacho${nota}. Se formará una cola continua creciente.`;
        this.renderMath(this.dom.alertEstabilidad);
      } else {
        this.dom.alertEstabilidad.style.display = 'none';
      }
    },

    /**
     * Panel de verificación analítica de la configuración actual.
     * El modelo admite NC = 1 (M/M/1, carril existente) o NC = 2 (M/M/2, + carril reversible),
     * por lo que siempre existe referencia teórica de Kendall (§4).
     */
    actualizarNotaNC: function () {
      const p = this.parametros;
      const panel = this.dom.panelAnaliticoActual;
      if (!panel) return;
      const titulo = `<h4 style="color: #fff; font-size: 13px; margin-bottom: 6px;">🎛️ Configuración actual del simulador (NC = ${p.NC})</h4>`;
      const an = SimModelo.analitico(p.TLL, p.TS * (p.LLU ? 0.8 : 1), p.NC, 0);
      if (!an.aplicable) {
        panel.innerHTML = titulo + `<p>⚠️ ${an.motivo}</p>`;
        return;
      }
      panel.innerHTML = titulo +
        `<p>M/M/${p.NC} con \\(\\mathit{TLL} = ${p.TLL}\\ \\text{veh/h}\\) y \\(\\mathit{TS} = ${Math.round(an.TS)}\\ \\text{veh/h}\\):</p>` +
        `<p style="margin:6px 0;">\\[\\mathit{UT} = ${(an.UT * 100).toFixed(1)}\\% \\qquad \\mathit{LC} = ${an.LC.toFixed(2)}\\ \\text{veh} \\qquad ` +
        `\\mathit{TE} = ${an.TE_s.toFixed(2)}\\ \\text{s} \\qquad \\mathit{TR} = ${an.TR_min.toFixed(2)}\\ \\text{min}\\]</p>` +
        '<p>(valores de régimen permanente, sin retenciones, buses, pesados ni incidentes).</p>';
      this.renderMath(panel);
    },

    iniciarSimulacion: function () {
      this.sim = new SimModelo.Simulacion(this.parametros);
      this.animador.conectar(this.sim);
      this.enEjecucion = true;
      this.enPausa = false;
      this.dom.simStatusText.textContent = 'En ejecución (DES)';
      this.dom.simStatusText.className = 'badge-tag des';
      this.dom.btnGuardar.disabled = false;
    },

    togglePausa: function () {
      this.enPausa = !this.enPausa;
      if (this.enPausa) {
        this.dom.simStatusText.textContent = 'Pausado';
        this.dom.simStatusText.className = 'badge-tag unah';
      } else {
        this.dom.simStatusText.textContent = 'En ejecución (DES)';
        this.dom.simStatusText.className = 'badge-tag des';
      }
    },

    reiniciarSimulacionConParametros: function () {
      this.iniciarSimulacion();
    },

    iniciarLoopAnimacion: function () {
      const self = this;
      function loop(tiempoActual) {
        if (!self.ultimoFrameTime) self.ultimoFrameTime = tiempoActual;
        const deltaReal = (tiempoActual - self.ultimoFrameTime) / 1000;
        self.ultimoFrameTime = tiempoActual;

        if (self.enEjecucion && !self.enPausa && self.sim) {
          const deltaSimulado = deltaReal * self.velocidad;
          const tiempoObjetivo = self.sim.RE + deltaSimulado;
          const terminada = self.sim.avanzarHasta(tiempoObjetivo);

          self.actualizarIndicadores();

          if (terminada) {
            self.enEjecucion = false;
            self.dom.simStatusText.textContent = 'Corrida Finalizada';
            self.dom.simStatusText.className = 'badge-tag';
          }
        }

        self.animador.frame(deltaReal, self.velocidad);
        requestAnimationFrame(loop);
      }
      requestAnimationFrame(loop);
    },

    actualizarIndicadores: function () {
      if (!this.sim) return;
      const res = this.sim.resultados();

      // Formato reloj
      const segAbs = Math.round(this.sim.relojAbsoluto);
      const h = Math.floor(segAbs / 3600);
      const m = Math.floor((segAbs % 3600) / 60);
      const s = segAbs % 60;
      this.dom.relojDigital.textContent = 
        String(h).padStart(2, '0') + ':' + 
        String(m).padStart(2, '0') + ':' + 
        String(s).padStart(2, '0');

      this.dom.relojFranja.textContent = `Reloj Maestro RE: ${(this.sim.RE / 60).toFixed(1)} min transcurridos (${this.sim.franja.nombre})`;

      // Actualizar KPIs
      const utPct = (res.UT * 100).toFixed(1);
      this.dom.kpiUT.textContent = utPct + ' %';
      if (res.UT < 0.70) {
        this.dom.tagStatusUT.textContent = 'Fluido';
        this.dom.tagStatusUT.className = 'kpi-tag-status optimo';
      } else if (res.UT < 0.90) {
        this.dom.tagStatusUT.textContent = 'Congestión Media';
        this.dom.tagStatusUT.className = 'kpi-tag-status moderado';
      } else {
        this.dom.tagStatusUT.textContent = 'Saturación Crítica';
        this.dom.tagStatusUT.className = 'kpi-tag-status saturado';
      }

      this.dom.kpiLC.textContent = (res.LC).toFixed(1) + ' veh';
      this.dom.kpiLCmax.textContent = res.LCmax + ' veh';

      this.dom.kpiTE.textContent = (res.TE_s).toFixed(1) + ' s';
      this.dom.kpiTR.textContent = (res.TR_min).toFixed(2) + ' min';

      // Actualizar gráfica de cola en tiempo real periódicamente
      if (Date.now() - this.intervaloMuestraGrafica > 400 && this.dom.chartCola) {
        this.intervaloMuestraGrafica = Date.now();
        this.renderGraficaCola();
      }
    },

    renderGraficaCola: function () {
      const vacio = document.getElementById('chartColaVacio');
      // Mientras la simulación no haya acumulado datos, se explica qué se verá y cuándo.
      if (!this.sim || this.sim.serie.length < 3) { if (vacio) vacio.style.display = 'flex'; return; }
      if (vacio) vacio.style.display = 'none';
      const serieCola = this.sim.serie.map(pt => [pt.t / 60, pt.cola]);
      const sombras = this.sim.ventanasRetencion.map(w => [
        w.ini / 60,
        (w.fin != null ? w.fin : this.sim.RE) / 60
      ]);

      Graficas.lineas(this.dom.chartCola, {
        series: [{
          nombre: 'Longitud de cola LC (vehículos)',
          color: '#38bdf8',
          datos: serieCola,
          relleno: true
        }],
        sombras: sombras,
        xMax: Math.max(1, this.sim.duracion / 60),
        xFmt: x => x.toFixed(0) + ' min',
        yTitulo: 'Vehículos en espera'
      });
    },

    ejecutarComparativaEscenarios: function () {
      const self = this;
      const N = 30; // Réplicas estocásticas según propuesta §6.3
      const resultadosEscenarios = [];

      SimModelo.ESCENARIOS.forEach(esc => {
        const rep = SimModelo.ejecutarReplicas(esc.params, N);
        resultadosEscenarios.push({
          escenario: esc,
          resumen: rep.resumen
        });
      });

      // Gráfica TE (Tiempo medio de espera)
      if (this.dom.chartComparativoTE) {
        Graficas.barrasIC(this.dom.chartComparativoTE, {
          titulo: 'Tiempo Medio de Espera en Cola (TE)',
          unidad: 'segundos (s)',
          items: resultadosEscenarios.map(item => ({
            etiqueta: item.escenario.corto,
            color: item.escenario.color,
            media: item.resumen.TE_s.media,
            ic: item.resumen.TE_s.ic
          }))
        });
      }

      // Gráfica TR (Tiempo total de recorrido Loarque-km 5)
      if (this.dom.chartComparativoTR) {
        Graficas.barrasIC(this.dom.chartComparativoTR, {
          titulo: 'Tiempo Total de Recorrido Loarque – km 5 (TR)',
          unidad: 'minutos (min)',
          referencia: {
            valor: 6.00,
            etiqueta: 'T_libre = 6.0 min (50 km/h)'
          },
          items: resultadosEscenarios.map(item => ({
            etiqueta: item.escenario.corto,
            color: item.escenario.color,
            media: item.resumen.TR_min.media,
            ic: item.resumen.TR_min.ic
          }))
        });
      }
    },

    actualizarTablasAnaliticas: function () {
      const tbody = document.getElementById('tablaAnaliticaBody');
      if (!tbody) return;

      tbody.innerHTML = '';
      SimModelo.VALIDACION.forEach(val => {
        const p = val.params;
        const an = SimModelo.analitico(p.TLL, p.TS, p.NC, p.TRET);
        const tr = document.createElement('tr');
        tr.innerHTML = `
          <td><span class="tag-ej ${val.id}">${val.nombre}</span></td>
          <td>${p.NC} carril(es)</td>
          <td>${(an.UT * 100).toFixed(1)} %</td>
          <td><strong>${an.LC.toFixed(2)}</strong> veh</td>
          <td><strong>${an.TE_s.toFixed(2)}</strong> s</td>
          <td>6.00 min</td>
          <td><strong style="color: #38bdf8;">${an.TR_min.toFixed(2)} min</strong> (${(an.TR_min * 60).toFixed(1)} s)</td>
          <td><span class="badge-tag des">M/M/${p.NC} Verificado</span></td>
        `;
        tbody.appendChild(tr);
      });
    },

    guardarCorridaSQLite: function () {
      if (!this.sim) {
        alert('Debes iniciar una simulación antes de registrarla.');
        return;
      }
      const res = this.sim.resultados();
      const registro = {
        estrategia: this.sim.estrategia.nombre,
        franja: this.sim.franja.nombre,
        params: Object.assign({}, this.parametros),
        metricas: {
          UT: (res.UT * 100).toFixed(1),
          LC: (res.LC).toFixed(2),
          LCmax: res.LCmax,
          TE_s: (res.TE_s).toFixed(2),
          TR_min: (res.TR_min).toFixed(2),
          llegadas: res.llegadas,
          servidos: res.servidos
        }
      };

      RepoCorridas.guardar(registro);
      this.renderHistorial();
      alert(`✅ Corrida registrada exitosamente en SQLite (ID: ${registro.id}).\nUT: ${registro.metricas.UT}% | LC: ${registro.metricas.LC} veh | TR: ${registro.metricas.TR_min} min`);
    },

    renderHistorial: function () {
      if (!this.dom.tablaHistorialBody) return;
      const corridas = RepoCorridas.obtenerTodas();
      this.dom.tablaHistorialBody.innerHTML = '';

      if (!corridas.length) {
        this.dom.tablaHistorialBody.innerHTML = `<tr><td colspan="8" style="text-align: center; color: var(--text-dim); padding: 24px;">No hay corridas registradas aún. Haz clic en "Guardar en Base de Datos" tras ejecutar una simulación.</td></tr>`;
        return;
      }

      corridas.forEach(item => {
        const tr = document.createElement('tr');
        tr.innerHTML = `
          <td><strong>#${item.id}</strong><div style="font-size: 10px; color: var(--text-dim);">${item.fecha}</div></td>
          <td><span class="badge-tag">${item.estrategia}</span></td>
          <td>TLL: ${item.params.TLL} | TS: ${item.params.TS} | NC: ${item.params.NC}<div style="font-size: 10px; color: var(--text-dim);">TRET: ${item.params.TRET} | TPASO: ${item.params.TPASO != null ? item.params.TPASO : '—'} | PB: ${item.params.PB}% | PP: ${item.params.PP}% | TV: ${item.params.TV} s | IN: ${item.params.IN ? 'Sí' : 'No'}</div></td>
          <td>${item.metricas.UT} %</td>
          <td>${item.metricas.LC} veh</td>
          <td>${item.metricas.TE_s} s</td>
          <td><strong style="color: #38bdf8;">${item.metricas.TR_min} min</strong></td>
          <td>
            <button class="btn-secondary" style="padding: 4px 8px; font-size: 11px;" onclick="window.eliminarCorrida(${item.id})">🗑️</button>
          </td>
        `;
        this.dom.tablaHistorialBody.appendChild(tr);
      });
    }
  };

  // Exponer método para eliminar corrida desde HTML onclick
  window.eliminarCorrida = function (id) {
    if (confirm(`¿Eliminar la corrida #${id}?`)) {
      RepoCorridas.eliminar(id);
      App.renderHistorial();
    }
  };

  // Inicializar al cargar el DOM
  document.addEventListener('DOMContentLoaded', function () {
    App.init();
  });

  window.AppSimulador = App;
})();
