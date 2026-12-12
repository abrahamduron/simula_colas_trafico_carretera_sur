/* =============================================================================
 * Animación de la CA-5 Sur (tramo km 5 El Tizatillo → Puente Germania →
 * Rotonda de Loarque). Vista cenital estilizada sobre <canvas>.
 *
 * La animación NO calcula nada del modelo: solo dibuja el estado del motor
 * (cola FIFO, carriles/servidores, retenciones, incidentes) en cada cuadro.
 * ========================================================================== */
(function (global) {
  'use strict';

  const LANE_H = 30;
  const N_CARRILES = 2; // sentido evaluado: carril existente (0) + carril reversible (1). Vía total = 3 carriles (1 opuesto + 2)
  const GAP = 5;
  const COLORES_EC = { Libre: '#10B981', Ocupado: '#F59E0B', Retenido: '#EF4444', Cerrado: '#475569' };
  const AUTOS = ['#F8FAFC', '#CBD5E1', '#94A3B8', '#DC2626', '#2563EB', '#111827', '#0EA5E9', '#B45309', '#16A34A', '#7C3AED', '#E2E8F0', '#334155'];
  const BUSES = [['#F59E0B', '#FFFBEB'], ['#2563EB', '#EFF6FF'], ['#DC2626', '#FEF2F2'], ['#059669', '#ECFDF5'], ['#7C3AED', '#F5F3FF']];
  const CAMIONES = [['#1D4ED8', '#E5E7EB'], ['#B91C1C', '#F3F4F6'], ['#374151', '#F59E0B'], ['#0F766E', '#E2E8F0'], ['#F8FAFC', '#64748B'], ['#9A3412', '#FDE68A']];
  const DIMS = { liviano: [24, 12], pickup: [28, 12], bus: [44, 14], pesado: [54, 14] };

  /* ------------------------------ utilidades ----------------------------- */
  function rr(ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  const pick = (arr, rng) => arr[Math.floor(rng() * arr.length)];
  const fmtMMSS = (s) => {
    s = Math.max(0, Math.round(s));
    return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
  };

  function etiqueta(ctx, x, y, texto, { bg = 'rgba(15,23,42,0.82)', fg = '#E2E8F0', font = '600 11px system-ui, sans-serif', align = 'left', pad = 6, borde = null } = {}) {
    ctx.font = font;
    const w = ctx.measureText(texto).width + pad * 2, h = 19;
    const x0 = align === 'center' ? x - w / 2 : align === 'right' ? x - w : x;
    rr(ctx, x0, y - h / 2, w, h, 6); ctx.fillStyle = bg; ctx.fill();
    if (borde) { ctx.strokeStyle = borde; ctx.lineWidth = 1; ctx.stroke(); }
    ctx.fillStyle = fg; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillText(texto, x0 + pad, y + 0.5);
    return w;
  }

  /* ------------------------- dibujo de vehículos ------------------------- */
  function dibujarVehiculo(ctx, s, dir, frenando) {
    const L = s.len, A = s.ancho;
    ctx.save();
    ctx.translate(s.x, s.y);
    if (dir < 0) ctx.scale(-1, 1);
    // sombra
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    rr(ctx, -L / 2 + 1.5, -A / 2 + 2, L, A, 3); ctx.fill();

    if (s.visual === 'pesado') {
      // remolque / contenedor
      ctx.fillStyle = s.c2; rr(ctx, -L / 2, -A / 2, L - 14, A, 2); ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.18)'; ctx.lineWidth = 1;
      for (let i = -L / 2 + 5; i < L / 2 - 16; i += 5) { ctx.beginPath(); ctx.moveTo(i, -A / 2 + 1); ctx.lineTo(i, A / 2 - 1); ctx.stroke(); }
      // cabina
      ctx.fillStyle = s.c1; rr(ctx, L / 2 - 12, -A / 2 + 0.5, 12, A - 1, 3); ctx.fill();
      ctx.fillStyle = '#0F172A'; rr(ctx, L / 2 - 5, -A / 2 + 2, 3.5, A - 4, 1); ctx.fill();
    } else if (s.visual === 'bus') {
      ctx.fillStyle = s.c1; rr(ctx, -L / 2, -A / 2, L, A, 4); ctx.fill();
      ctx.fillStyle = s.c2; rr(ctx, -L / 2 + 3, -A / 2 + 3, L - 9, A - 6, 2); ctx.fill();
      ctx.fillStyle = 'rgba(15,23,42,0.35)';
      rr(ctx, -L / 2 + 10, -2.5, 8, 5, 1); ctx.fill();
      rr(ctx, -2, -2.5, 8, 5, 1); ctx.fill();
      ctx.fillStyle = '#0F172A'; rr(ctx, L / 2 - 5, -A / 2 + 2, 3.5, A - 4, 1); ctx.fill();
    } else if (s.visual === 'pickup') {
      ctx.fillStyle = s.c1; rr(ctx, -L / 2, -A / 2, L, A, 3.5); ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,0.30)'; rr(ctx, -L / 2 + 2, -A / 2 + 2, L * 0.42, A - 4, 1.5); ctx.fill();
      ctx.fillStyle = '#0F172A'; rr(ctx, L * 0.12, -A / 2 + 1.6, 4, A - 3.2, 1.5); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.18)'; rr(ctx, -L * 0.06, -A / 2 + 2, L * 0.17, A - 4, 1.5); ctx.fill();
    } else {
      ctx.fillStyle = s.c1; rr(ctx, -L / 2, -A / 2, L, A, 4); ctx.fill();
      ctx.fillStyle = '#0F172A';
      rr(ctx, L * 0.10, -A / 2 + 1.6, 4.5, A - 3.2, 1.5); ctx.fill();   // parabrisas
      rr(ctx, -L * 0.36, -A / 2 + 2, 3, A - 4, 1); ctx.fill();          // vidrio trasero
      ctx.fillStyle = 'rgba(255,255,255,0.20)'; rr(ctx, -L * 0.22, -A / 2 + 2.2, L * 0.30, A - 4.4, 1.5); ctx.fill(); // techo
    }
    // faros delanteros
    ctx.fillStyle = '#FEF9C3';
    ctx.fillRect(L / 2 - 1.5, -A / 2 + 1.5, 1.5, 2.5); ctx.fillRect(L / 2 - 1.5, A / 2 - 4, 1.5, 2.5);
    // luces de freno
    ctx.fillStyle = frenando ? '#FF3B3B' : '#7F1D1D';
    if (frenando) { ctx.shadowColor = '#FF3B3B'; ctx.shadowBlur = 6; }
    ctx.fillRect(-L / 2, -A / 2 + 1.5, 1.6, 2.5); ctx.fillRect(-L / 2, A / 2 - 4, 1.6, 2.5);
    ctx.restore();
  }

  function crearSprite(id, tipo, rng) {
    let visual = tipo;
    if (tipo === 'liviano' && rng() < 0.28) visual = 'pickup';
    const [len, ancho] = DIMS[visual];
    let c1, c2;
    if (visual === 'bus') [c1, c2] = pick(BUSES, rng);
    else if (visual === 'pesado') [c1, c2] = pick(CAMIONES, rng);
    else c1 = pick(AUTOS, rng);
    return { id, tipo, visual, len, ancho, c1, c2, x: -len - 20, y: 0, lane: 0, estado: 'cola', oculto: false, parado: false };
  }

  /* ================================ Animador ============================== */
  class Animador {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.rng = SimModelo.crearRNG(99);
      this.escena = { franja: 'pico', lluvia: false, estrategia: 'normal', NC: 1 };
      this.sprites = new Map();
      this.salidas = [];
      this.opuestos = [];
      this.proxOpuesto = 0;
      this.gotas = [];
      this.ocultos = 0;
      this.sim = null;
      this._layoutPendiente = true;
      new ResizeObserver(() => { this._layoutPendiente = true; }).observe(canvas);
    }

    configurarEscena(cfg) {
      Object.assign(this.escena, cfg);
      this._layoutPendiente = true;
    }

    conectar(sim) {
      this.sim = sim;
      this.sprites.clear();
      this.salidas = [];
      sim.onEvento = (tipo, v) => this._evento(tipo, v);
    }

    /* ------------------------------ geometría ---------------------------- */
    _layout() {
      const rect = this.canvas.getBoundingClientRect();
      this.dpr = window.devicePixelRatio || 1;
      this.W = Math.max(320, rect.width);
      this.H = Math.max(300, rect.height);
      this.canvas.width = Math.round(this.W * this.dpr);
      this.canvas.height = Math.round(this.H * this.dpr);
      this.yBermaSup = 150;
      this.yOpp = this.yBermaSup + 10;
      this.yMediana = this.yOpp + LANE_H;
      this.yEval = this.yMediana + 10;
      this.yBermaInf = this.yEval + N_CARRILES * LANE_H;
      this.yAcera = this.yBermaInf + 10;
      this.ySuelo = this.yAcera + 12;
      this.xStop = Math.round(this.W * 0.58);
      this.Lb = Math.max(96, Math.round(this.W * 0.11));
      this.xExit = this.xStop + this.Lb;
      this._construirFondo();
      this._layoutPendiente = false;
    }
    laneY(k) { return this.yBermaInf - LANE_H / 2 - k * LANE_H; }
    oppY() { return this.yOpp + LANE_H / 2; }

    /* ------------------------- fondo estático ---------------------------- */
    _construirFondo() {
      const W = this.W, H = this.H, dpr = this.dpr;
      const bg = document.createElement('canvas');
      bg.width = Math.round(W * dpr); bg.height = Math.round(H * dpr);
      const ctx = bg.getContext('2d');
      ctx.scale(dpr, dpr);
      const rng = SimModelo.crearRNG(7);
      const e = this.escena;

      // Cielo según franja y clima
      const cielo = ctx.createLinearGradient(0, 0, 0, this.yBermaSup);
      if (e.lluvia) { cielo.addColorStop(0, '#1E293B'); cielo.addColorStop(1, '#64748B'); }
      else if (e.franja === 'pico') { cielo.addColorStop(0, '#0B1E46'); cielo.addColorStop(0.55, '#4A6FA5'); cielo.addColorStop(1, '#F4B172'); }
      else { cielo.addColorStop(0, '#1D4ED8'); cielo.addColorStop(1, '#93C5FD'); }
      ctx.fillStyle = cielo; ctx.fillRect(0, 0, W, this.yBermaSup);

      if (!e.lluvia) {
        const sx = e.franja === 'pico' ? W * 0.82 : W * 0.5, sy = e.franja === 'pico' ? 92 : 30;
        const sol = ctx.createRadialGradient(sx, sy, 2, sx, sy, 60);
        sol.addColorStop(0, e.franja === 'pico' ? 'rgba(255,214,140,0.95)' : 'rgba(255,255,220,0.95)');
        sol.addColorStop(1, 'rgba(255,214,140,0)');
        ctx.fillStyle = sol; ctx.beginPath(); ctx.arc(sx, sy, 60, 0, Math.PI * 2); ctx.fill();
      }
      // Nubes
      ctx.fillStyle = e.lluvia ? 'rgba(148,163,184,0.45)' : 'rgba(255,255,255,0.55)';
      for (let i = 0; i < 6; i++) {
        const cx = rng() * W, cy = 18 + rng() * 45, r = 10 + rng() * 14;
        for (let j = 0; j < 4; j++) { ctx.beginPath(); ctx.arc(cx + j * r * 0.9, cy + (j % 2) * 4, r * (0.8 + rng() * 0.4), 0, Math.PI * 2); ctx.fill(); }
      }

      // Cerros de Tegucigalpa (3 capas)
      const capas = [
        { base: 92, amp: 34, c: e.lluvia ? '#475569' : '#4B6B79' },
        { base: 118, amp: 30, c: e.lluvia ? '#3F5A4A' : '#3F7A4E' },
        { base: 140, amp: 18, c: e.lluvia ? '#3B5B3A' : '#4E8B45' },
      ];
      const perfiles = capas.map((cp, idx) => {
        const f1 = 0.004 + rng() * 0.004, f2 = 0.013 + rng() * 0.01, p1 = rng() * 6, p2 = rng() * 6;
        const yAt = (x) => cp.base - cp.amp * (0.55 + 0.30 * Math.sin(x * f1 + p1) + 0.15 * Math.sin(x * f2 + p2));
        ctx.fillStyle = cp.c; ctx.beginPath(); ctx.moveTo(0, this.yBermaSup);
        for (let x = 0; x <= W + 10; x += 10) ctx.lineTo(x, yAt(x));
        ctx.lineTo(W, this.yBermaSup); ctx.closePath(); ctx.fill();
        // casas coloridas sobre las laderas (capas 1 y 2)
        if (idx >= 1) {
          const n = Math.round(W / (idx === 1 ? 26 : 40));
          for (let i = 0; i < n; i++) {
            const x = rng() * W, y = yAt(x) + 4 + rng() * (idx === 1 ? 10 : 6);
            if (y > this.yBermaSup - 6) continue;
            const w = 7 + rng() * 7, h = 5 + rng() * 4;
            ctx.fillStyle = pick(['#F4A261', '#E9C46A', '#A8DADC', '#E76F51', '#F1FAEE', '#90BE6D', '#CDB4DB', '#FFD6A5'], rng);
            ctx.fillRect(x, y - h, w, h);
            ctx.fillStyle = pick(['#7F1D1D', '#9CA3AF', '#92400E'], rng);
            ctx.fillRect(x - 1, y - h - 2, w + 2, 2.5);
          }
        }
        return yAt;
      });
      // Pinos
      for (let i = 0; i < W / 22; i++) {
        const x = rng() * W, y = perfiles[2](x) + 6 + rng() * 6;
        if (y > this.yBermaSup - 2) continue;
        const h = 9 + rng() * 9;
        ctx.fillStyle = e.lluvia ? '#1F3B2A' : '#1E4D2B';
        ctx.beginPath(); ctx.moveTo(x, y - h); ctx.lineTo(x - h * 0.35, y); ctx.lineTo(x + h * 0.35, y); ctx.closePath(); ctx.fill();
      }

      // Suelo inferior
      const suelo = ctx.createLinearGradient(0, this.ySuelo, 0, H);
      suelo.addColorStop(0, e.lluvia ? '#36503A' : '#5B8C47'); suelo.addColorStop(1, e.lluvia ? '#26382A' : '#3F6B35');
      ctx.fillStyle = suelo; ctx.fillRect(0, this.yAcera, W, H - this.yAcera);

      // Quebrada bajo el Puente Germania
      const qx = this.xStop + this.Lb * 0.5;
      ctx.fillStyle = e.lluvia ? '#475F7A' : '#3B82A6';
      ctx.beginPath();
      ctx.moveTo(qx - 16, this.yBermaSup - 8);
      ctx.bezierCurveTo(qx - 30, 200, qx + 18, 260, qx - 10, H);
      ctx.lineTo(qx + 30, H);
      ctx.bezierCurveTo(qx + 50, 260, qx + 6, 200, qx + 16, this.yBermaSup - 8);
      ctx.closePath(); ctx.fill();

      // Casas y árboles bajo la vía
      for (let i = 0; i < W / 34; i++) {
        const x = rng() * W, y = this.ySuelo + 18 + rng() * (H - this.ySuelo - 30);
        if (Math.abs(x - qx) < 50) continue;
        if (rng() < 0.55) {
          const w = 14 + rng() * 14, h = 10 + rng() * 8;
          ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(x + 2, y + 2, w, h);
          ctx.fillStyle = pick(['#F4A261', '#E9C46A', '#A8DADC', '#E76F51', '#F1FAEE', '#B5E48C', '#FFADAD'], rng);
          ctx.fillRect(x, y, w, h);
          ctx.fillStyle = pick(['#991B1B', '#9CA3AF', '#B45309'], rng);
          ctx.fillRect(x, y, w, h * 0.45);
        } else {
          const r = 6 + rng() * 6;
          ctx.fillStyle = 'rgba(0,0,0,0.22)'; ctx.beginPath(); ctx.arc(x + 2, y + 2, r, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = pick(['#2F6B3A', '#3C7D43', '#24552F'], rng); ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
        }
      }

      // Carretera: bermas, aceras y calzada
      ctx.fillStyle = '#9CA3AF'; ctx.fillRect(0, this.yBermaSup - 6, W, 6);
      ctx.fillStyle = '#9CA3AF'; ctx.fillRect(0, this.yAcera, W, 12);
      ctx.fillStyle = '#3A3F47'; ctx.fillRect(0, this.yBermaSup, W, this.yAcera - this.yBermaSup);
      ctx.fillStyle = '#2B2F36'; ctx.fillRect(0, this.yOpp, W, LANE_H);
      ctx.fillRect(0, this.yEval, W, N_CARRILES * LANE_H);
      // textura de asfalto
      ctx.fillStyle = 'rgba(255,255,255,0.025)';
      for (let i = 0; i < W * 1.2; i++) ctx.fillRect(rng() * W, this.yOpp + rng() * (this.yBermaInf - this.yOpp), 1.2, 1.2);
      // tablero del puente (concreto)
      ctx.fillStyle = 'rgba(148,163,184,0.16)';
      ctx.fillRect(this.xStop, this.yBermaSup, this.Lb, this.yAcera - this.yBermaSup);

      // Mediana (doble línea amarilla + barrera)
      ctx.fillStyle = '#4B5563'; ctx.fillRect(0, this.yMediana, W, 10);
      ctx.fillStyle = '#FACC15'; ctx.fillRect(0, this.yMediana + 2, W, 1.6); ctx.fillRect(0, this.yMediana + 6.4, W, 1.6);
      // Bordes blancos
      ctx.fillStyle = '#E5E7EB';
      ctx.fillRect(0, this.yOpp + 1, W, 1.5); ctx.fillRect(0, this.yBermaInf - 2.5, W, 1.5);
      // Separadores de carril (discontinuos; continuos sobre el puente)
      for (let k = 1; k < N_CARRILES; k++) {
        const y = this.yBermaInf - k * LANE_H - 0.75;
        ctx.fillStyle = (e.estrategia === 'reversible' || e.NC >= 2) ? '#F59E0B' : '#E5E7EB';
        for (let x = 0; x < W; x += 26) {
          if (x > this.xStop - 30 && x < this.xExit) continue;
          ctx.fillRect(x, y, 14, 1.5);
        }
        ctx.fillRect(this.xStop - 30, y, this.Lb + 30, 1.5);
      }
      // Flechas sentido contrario
      ctx.fillStyle = 'rgba(229,231,235,0.35)';
      for (let x = 60; x < W; x += 180) this._flecha(ctx, x, this.oppY(), -1);

      // Carriles cerrados (no habilitados) y carril reversible
      for (let k = 0; k < N_CARRILES; k++) {
        const y0 = this.yBermaInf - (k + 1) * LANE_H, cy = this.laneY(k);
        if (k >= e.NC) {
          ctx.save();
          ctx.beginPath(); ctx.rect(0, y0 + 1, W, LANE_H - 2); ctx.clip();
          ctx.fillStyle = 'rgba(15,23,42,0.55)'; ctx.fillRect(0, y0, W, LANE_H);
          ctx.strokeStyle = 'rgba(245,158,11,0.16)'; ctx.lineWidth = 6;
          for (let x = -40; x < W + 40; x += 22) { ctx.beginPath(); ctx.moveTo(x, y0 + LANE_H); ctx.lineTo(x + LANE_H, y0); ctx.stroke(); }
          ctx.restore();
          for (let x = 40; x < W - 30; x += 70) this._cono(ctx, x, y0 + 3);
          for (let x = this.xStop - 20; x < this.xExit + 20; x += 18) this._cono(ctx, x, cy);
          etiqueta(ctx, 120, cy, `${k === 1 ? 'Carril reversible' : 'Carril ' + (k + 1)} · no habilitado${e.estrategia === 'retencion' ? ' (obra)' : ''}`, { bg: 'rgba(15,23,42,0.75)', fg: '#94A3B8', font: '600 10px system-ui, sans-serif' });
        } else {
          if (k === 1) {
            ctx.fillStyle = 'rgba(245,158,11,0.10)'; ctx.fillRect(0, y0, W, LANE_H);
            ctx.fillStyle = 'rgba(245,158,11,0.55)';
            for (let x = 30; x < this.xStop - 40; x += 90) this._chevron(ctx, x, cy);
          }
          ctx.fillStyle = 'rgba(229,231,235,0.30)';
          for (let x = this.xExit + 50; x < W - 60; x += 150) this._flecha(ctx, x, cy, 1);
        }
      }

      // Barandas del puente
      for (const y of [this.yBermaSup - 7, this.yAcera + 1]) {
        ctx.fillStyle = '#CBD5E1'; ctx.fillRect(this.xStop - 6, y, this.Lb + 12, 6);
        ctx.fillStyle = '#64748B';
        for (let x = this.xStop - 4; x < this.xExit + 6; x += 9) ctx.fillRect(x, y, 2, 6);
      }

      // Rotonda de Loarque (borde derecho)
      const rcx = W + 46, rcy = (this.yOpp + this.yBermaInf) / 2, rO = (this.yBermaInf - this.yOpp) / 2 + 28;
      ctx.fillStyle = '#9CA3AF'; ctx.beginPath(); ctx.arc(rcx, rcy, rO + 6, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#2B2F36'; ctx.beginPath(); ctx.arc(rcx, rcy, rO, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#E5E7EB'; ctx.beginPath(); ctx.arc(rcx, rcy, rO * 0.52 + 3, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#4D7C0F'; ctx.beginPath(); ctx.arc(rcx, rcy, rO * 0.52, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#F8FAFC'; ctx.beginPath(); ctx.arc(rcx - 14, rcy, 6, 0, Math.PI * 2); ctx.fill();

      // Postes de tendido eléctrico
      ctx.strokeStyle = 'rgba(15,23,42,0.55)'; ctx.lineWidth = 0.8;
      ctx.beginPath(); ctx.moveTo(0, this.yBermaSup - 30); ctx.lineTo(W, this.yBermaSup - 30); ctx.stroke();
      for (let x = 30; x < W; x += 140) {
        if (x > this.xStop - 20 && x < this.xExit + 20) continue;
        ctx.fillStyle = '#57534E'; ctx.fillRect(x, this.yBermaSup - 36, 3, 30);
        ctx.fillRect(x - 6, this.yBermaSup - 33, 15, 2);
      }

      // Parada de bus sin bahía
      const xp = Math.round(W * 0.27);
      ctx.fillStyle = '#1D4ED8'; rr(ctx, xp, this.yAcera + 1, 34, 10, 2); ctx.fill();
      ctx.fillStyle = '#F8FAFC'; ctx.font = '700 7px system-ui, sans-serif'; ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
      ctx.fillText('PARADA', xp + 4, this.yAcera + 6.5);
      etiqueta(ctx, xp - 4, this.yAcera + 26, 'Parada de bus sin bahía', { font: '600 10px system-ui, sans-serif' });

      // Decoración de obra (estrategia de retención)
      if (e.estrategia === 'retencion') {
        this._excavadora(ctx, this.xExit + 40, this.yAcera + 34);
        etiqueta(ctx, this.xExit + 66, this.yAcera + 34, 'Ampliación a 3 carriles · SIT / AMDC', { bg: 'rgba(245,158,11,0.92)', fg: '#1F2937', font: '700 10px system-ui, sans-serif' });
      }

      // Señalización y rótulos
      this._cartelVerde(ctx, 12, 64, ['km 5 · El Tizatillo', 'Desde el sur (CA-5)']);
      this._cartelVerde(ctx, W - 176, 64, ['Rotonda de Loarque', 'Tegucigalpa  ➜']);
      etiqueta(ctx, this.xStop + this.Lb / 2, this.yBermaSup - 22, 'Puente Germania · punto crítico (estación de servicio)', { align: 'center', bg: 'rgba(10,37,64,0.92)', borde: 'rgba(56,189,248,0.6)', fg: '#E0F2FE' });
      // Señal de pendiente
      const xs = this.xStop - 110, ys = this.yAcera + 30;
      ctx.save(); ctx.translate(xs, ys); ctx.rotate(Math.PI / 4);
      ctx.fillStyle = '#FACC15'; ctx.fillRect(-9, -9, 18, 18); ctx.strokeStyle = '#1F2937'; ctx.lineWidth = 1.5; ctx.strokeRect(-7, -7, 14, 14);
      ctx.restore();
      ctx.fillStyle = '#1F2937'; ctx.font = '800 9px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.fillText('%', xs, ys + 1);
      etiqueta(ctx, xs + 18, ys, 'Pendiente pronunciada · pesados hasta 2.5×', { font: '600 10px system-ui, sans-serif' });

      etiqueta(ctx, 10, this.yBermaSup + 22 - 12, 'Sentido capital → sur (no evaluado)', { font: '600 10px system-ui, sans-serif', bg: 'rgba(15,23,42,0.6)', fg: '#94A3B8' });
      etiqueta(ctx, this.xExit + 16, this.yBermaInf + 4, 'Sentido evaluado: sur → capital ➜', { font: '700 10px system-ui, sans-serif', bg: 'rgba(16,185,129,0.9)', fg: '#052E16' });

      this.bg = bg;
    }

    _flecha(ctx, x, y, dir) {
      ctx.save(); ctx.translate(x, y); ctx.scale(dir, 1);
      ctx.fillRect(-14, -1.5, 18, 3);
      ctx.beginPath(); ctx.moveTo(10, 0); ctx.lineTo(2, -6); ctx.lineTo(2, 6); ctx.closePath(); ctx.fill();
      ctx.restore();
    }
    _chevron(ctx, x, y) {
      ctx.beginPath(); ctx.moveTo(x, y - 8); ctx.lineTo(x + 10, y); ctx.lineTo(x, y + 8); ctx.lineTo(x + 5, y + 8); ctx.lineTo(x + 15, y); ctx.lineTo(x + 5, y - 8); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(x + 14, y - 8); ctx.lineTo(x + 24, y); ctx.lineTo(x + 14, y + 8); ctx.lineTo(x + 19, y + 8); ctx.lineTo(x + 29, y); ctx.lineTo(x + 19, y - 8); ctx.closePath(); ctx.fill();
    }
    _cono(ctx, x, y) {
      ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.beginPath(); ctx.arc(x + 1, y + 1, 3.6, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#F97316'; ctx.beginPath(); ctx.arc(x, y, 3.6, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#F8FAFC'; ctx.beginPath(); ctx.arc(x, y, 1.8, 0, Math.PI * 2); ctx.fill();
    }
    _cartelVerde(ctx, x, y, lineas) {
      ctx.fillStyle = '#57534E'; ctx.fillRect(x + 20, y + 30, 3, 26); ctx.fillRect(x + 140, y + 30, 3, 26);
      ctx.fillStyle = '#065F46'; rr(ctx, x, y, 164, 34, 4); ctx.fill();
      ctx.strokeStyle = '#F8FAFC'; ctx.lineWidth = 1.2; rr(ctx, x + 2.5, y + 2.5, 159, 29, 3); ctx.stroke();
      ctx.fillStyle = '#F8FAFC'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.font = '800 11px system-ui, sans-serif'; ctx.fillText(lineas[0], x + 9, y + 11.5);
      ctx.font = '600 9.5px system-ui, sans-serif'; ctx.fillText(lineas[1], x + 9, y + 24);
    }
    _excavadora(ctx, x, y) {
      ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.fillRect(x - 13, y - 5, 28, 14);
      ctx.fillStyle = '#1F2937'; ctx.fillRect(x - 14, y - 8, 28, 4); ctx.fillRect(x - 14, y + 4, 28, 4);
      ctx.fillStyle = '#FACC15'; rr(ctx, x - 10, y - 6, 18, 12, 2); ctx.fill();
      ctx.fillStyle = '#0F172A'; ctx.fillRect(x - 2, y - 4, 6, 5);
      ctx.strokeStyle = '#EAB308'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(x + 6, y); ctx.lineTo(x + 22, y - 9); ctx.lineTo(x + 30, y - 2); ctx.stroke();
    }

    /* --------------------------- eventos del motor ----------------------- */
    _carrilesActivos() {
      const s = this.sim;
      const act = s.carriles.filter((c) => c.habilitado && !c.bloqueado).map((c) => c.id);
      return act.length ? act : s.carriles.filter((c) => c.habilitado).map((c) => c.id);
    }

    _evento(tipo, v) {
      if (tipo === 'llegada') {
        const s = crearSprite(v.id, v.tipo, this.rng);
        const act = this._carrilesActivos();
        const cuenta = {}; act.forEach((k) => (cuenta[k] = 0));
        for (const q of this.sim.cola) {
          const sp = this.sprites.get(q.id);
          if (sp && cuenta[sp.lane] !== undefined) cuenta[sp.lane]++;
        }
        s.lane = act.reduce((a, b) => (cuenta[b] < cuenta[a] ? b : a), act[0]);
        s.y = this.laneY(s.lane);
        this.sprites.set(v.id, s);
      } else if (tipo === 'inicio_servicio') {
        const s = this.sprites.get(v.id);
        if (s) { s.estado = 'servicio'; s.v = v; }
      } else if (tipo === 'fin_servicio') {
        const s = this.sprites.get(v.id);
        if (s) {
          this.sprites.delete(v.id);
          s.estado = 'salida';
          if (s.oculto || s.x < 0) { s.x = this.xExit - s.len / 2; s.oculto = false; }
          this.salidas.push(s);
        }
      } else if (tipo === 'inc_inicio') {
        const act = this._carrilesActivos();
        let i = 0;
        for (const q of this.sim.cola) {
          const sp = this.sprites.get(q.id);
          if (sp && !act.includes(sp.lane)) { sp.lane = act[i++ % act.length]; }
        }
      }
    }

    /* ------------------------------ actualización ------------------------ */
    _velocidadVisual(vel) { return 170 * Math.min(3.2, Math.max(1, Math.sqrt(vel))); }

    _actualizar(dt, vel) {
      const sim = this.sim, V = this._velocidadVisual(vel);
      // Cola FIFO repartida por carril
      const offs = [0, 0];
      this.ocultos = 0;
      for (const v of sim.cola) {
        const s = this.sprites.get(v.id);
        if (!s) continue;
        const tx = this.xStop - 8 - offs[s.lane] - s.len / 2;
        offs[s.lane] += s.len + GAP;
        if (tx - s.len / 2 < -2) { s.oculto = true; this.ocultos++; continue; }
        if (s.oculto) { s.oculto = false; s.x = -s.len; }
        const d = tx - s.x;
        s.x += Math.max(-V * dt * 0.5, Math.min(V * dt, d));
        s.parado = Math.abs(tx - s.x) < 1.5;
        s.y += (this.laneY(s.lane) - s.y) * Math.min(1, dt * 6);
      }
      // Vehículos en servicio (cruzando el punto crítico)
      for (const c of sim.carriles) {
        const v = c.vehiculo; if (!v) continue;
        const s = this.sprites.get(v.id); if (!s) continue;
        if (s.oculto) { s.oculto = false; s.x = this.xStop - s.len; }
        const frac = Math.min(1, Math.max(0, (sim.RE - v.ts) / Math.max(v.servicio, 1e-6)));
        const tx = this.xStop + frac * this.Lb;
        if (s.x < tx) s.x = Math.min(tx, s.x + V * dt * 2.5);
        s.parado = sim.retenido && frac === 0;
        s.y += (this.laneY(c.id) - s.y) * Math.min(1, dt * 5);
      }
      // Salida hacia Loarque (seguimiento simple para no traslaparse)
      const porCarril = [[], []];
      for (const s of this.salidas) {
        const f = s.tipo === 'pesado' ? 0.6 : s.tipo === 'bus' ? 0.78 : 1;
        s.x += V * f * dt;
        s.parado = false;
        porCarril[s.v ? s.v.carril : s.lane].push(s);
        if (s.v) s.y += (this.laneY(s.v.carril) - s.y) * Math.min(1, dt * 5);
      }
      for (const arr of porCarril) {
        arr.sort((a, b) => b.x - a.x);
        for (let i = 1; i < arr.length; i++) {
          const lim = arr[i - 1].x - arr[i - 1].len / 2 - 6 - arr[i].len / 2;
          if (arr[i].x > lim) arr[i].x = lim;
        }
      }
      this.salidas = this.salidas.filter((s) => s.x - s.len / 2 < this.W + 30);
      if (this.salidas.length > 80) this.salidas.splice(0, this.salidas.length - 80);
    }

    _actualizarOpuestos(dt, vel) {
      const V = this._velocidadVisual(vel) * 0.9;
      const bloqueado = this.escena.estrategia === 'retencion' && this.sim && !this.sim.retenido;
      this.proxOpuesto -= dt;
      const ultimo = this.opuestos[this.opuestos.length - 1];
      if (this.proxOpuesto <= 0 && this.opuestos.length < 16 && (!ultimo || ultimo.x < this.W - 20)) {
        const u = this.rng();
        const tipo = u < 0.12 ? 'pesado' : u < 0.24 ? 'bus' : 'liviano';
        const s = crearSprite(0, tipo, this.rng);
        s.x = this.W + 50; s.y = this.oppY();
        this.opuestos.push(s);
        this.proxOpuesto = (0.6 + this.rng() * 1.6) / Math.min(3, Math.sqrt(vel));
      }
      const stopX = this.xExit + 8;
      let prev = null;
      for (const s of this.opuestos) {
        let lim = -Infinity;
        if (bloqueado && s.x - s.len / 2 >= stopX - 1) lim = stopX + s.len / 2;
        if (prev) lim = Math.max(lim, prev.x + prev.len / 2 + GAP + 1 + s.len / 2);
        const nx = s.x - V * dt * (s.tipo === 'pesado' ? 0.75 : 1);
        s.parado = nx < lim;
        s.x = Math.max(lim, nx);
        prev = s;
      }
      this.opuestos = this.opuestos.filter((s) => s.x + s.len / 2 > -20);
    }

    /* -------------------------------- dibujo ----------------------------- */
    frame(dt, vel) {
      if (this._layoutPendiente) this._layout();
      const ctx = this.ctx, W = this.W, H = this.H;
      dt = Math.min(dt, 0.1);
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      ctx.drawImage(this.bg, 0, 0, W, H);

      this._actualizarOpuestos(dt, vel);
      for (const s of this.opuestos) dibujarVehiculo(ctx, s, -1, s.parado);

      if (this.sim) {
        this._actualizar(dt, vel);
        this._dibujarIncidentes();
        for (const s of this.salidas) dibujarVehiculo(ctx, s, 1, false);
        for (const s of this.sprites.values()) if (!s.oculto && s.x > -s.len) dibujarVehiculo(ctx, s, 1, s.parado);
        this._dibujarPortico();
        this._dibujarRetencion();
        this._dibujarDesborde();
      }
      if (this.escena.lluvia) this._lluvia(dt);
    }

    _dibujarPortico() {
      const ctx = this.ctx, x = this.xStop - 3;
      const ec = this.sim.estadoCarriles();
      ctx.fillStyle = 'rgba(241,245,249,0.9)';
      for (let k = 0; k < N_CARRILES; k++) if (ec[k] !== 'Cerrado') ctx.fillRect(this.xStop - 1, this.yBermaInf - (k + 1) * LANE_H + 2, 2.5, LANE_H - 4);
      ctx.fillStyle = '#0F172A'; rr(ctx, x - 9, this.yEval - 6, 9, N_CARRILES * LANE_H + 12, 3); ctx.fill();
      for (let k = 0; k < N_CARRILES; k++) {
        const y = this.laneY(k), c = COLORES_EC[ec[k]];
        ctx.save(); ctx.shadowColor = c; ctx.shadowBlur = ec[k] === 'Cerrado' ? 0 : 8;
        ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x - 4.5, y, 3.4, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }
    }

    _dibujarRetencion() {
      const sim = this.sim, ctx = this.ctx;
      if (sim.TRET <= 0) return;
      const cx = this.xStop - 26, cy = this.yBermaSup - 50;
      const resta = sim.proximoCambioRetencion != null ? sim.proximoCambioRetencion - sim.RE : 0;
      // Banderillero (agente de tránsito)
      const fx = this.xStop - 16, fy = this.yAcera + 6;
      ctx.fillStyle = '#F97316'; ctx.beginPath(); ctx.arc(fx, fy, 5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#F8FAFC'; ctx.beginPath(); ctx.arc(fx, fy, 2.6, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = sim.retenido ? '#DC2626' : '#16A34A'; ctx.beginPath(); ctx.arc(fx + 8, fy - 5, 3.6, 0, Math.PI * 2); ctx.fill();

      ctx.fillStyle = '#57534E'; ctx.fillRect(cx - 1.5, cy, 3, 26);
      if (sim.retenido) {
        ctx.save(); ctx.translate(cx, cy);
        ctx.fillStyle = '#DC2626'; ctx.beginPath();
        for (let i = 0; i < 8; i++) { const a = Math.PI / 8 + (i * Math.PI) / 4; ctx.lineTo(Math.cos(a) * 15, Math.sin(a) * 15); }
        ctx.closePath(); ctx.fill(); ctx.strokeStyle = '#FFF'; ctx.lineWidth = 1.5; ctx.stroke();
        ctx.fillStyle = '#FFF'; ctx.font = '800 8.5px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText('ALTO', 0, 0.5); ctx.restore();
        etiqueta(ctx, cx + 22, cy, `Retención por obra · TS = 0 · reanuda en ${fmtMMSS(resta)}`, { bg: 'rgba(220,38,38,0.95)', fg: '#FFF', font: '700 11px system-ui, sans-serif' });
      } else {
        ctx.fillStyle = '#16A34A'; ctx.beginPath(); ctx.arc(cx, cy, 14, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#FFF'; ctx.lineWidth = 1.5; ctx.stroke();
        ctx.fillStyle = '#FFF'; ctx.font = '800 8.5px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText('SIGA', cx, cy + 0.5);
        etiqueta(ctx, cx + 22, cy, `Paso habilitado · próxima retención en ${fmtMMSS(resta)}`, { bg: 'rgba(22,163,74,0.92)', fg: '#FFF', font: '700 11px system-ui, sans-serif' });
      }
    }

    _dibujarIncidentes() {
      const ctx = this.ctx, t = performance.now() / 1000;
      for (const c of this.sim.carriles) {
        if (!c.bloqueado) continue;
        const x = this.xStop + this.Lb * 0.45, y = this.laneY(c.id);
        const a = 0.35 + 0.35 * Math.sin(t * 8);
        ctx.fillStyle = `rgba(245,158,11,${a})`; ctx.beginPath(); ctx.arc(x, y, 18, 0, Math.PI * 2); ctx.fill();
        ctx.save(); ctx.translate(x, y); ctx.rotate(0.45);
        ctx.fillStyle = '#E5E7EB'; rr(ctx, -12, -6, 24, 12, 3); ctx.fill();
        ctx.fillStyle = '#0F172A'; ctx.fillRect(3, -4.5, 4, 9);
        ctx.restore();
        ctx.save(); ctx.translate(x - 30, y);
        ctx.fillStyle = '#DC2626'; ctx.beginPath(); ctx.moveTo(0, -7); ctx.lineTo(7, 6); ctx.lineTo(-7, 6); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#FFF'; ctx.beginPath(); ctx.moveTo(0, -3); ctx.lineTo(3.5, 3.5); ctx.lineTo(-3.5, 3.5); ctx.closePath(); ctx.fill();
        ctx.restore();
        etiqueta(ctx, x, y - 22, 'Incidente · carril bloqueado', { align: 'center', bg: 'rgba(245,158,11,0.95)', fg: '#1F2937', font: '700 10px system-ui, sans-serif' });
      }
    }

    _dibujarDesborde() {
      if (this.ocultos <= 0) return;
      etiqueta(this.ctx, 8, this.yEval + N_CARRILES * LANE_H / 2, `◀ +${this.ocultos.toLocaleString('es-HN')} veh. en cola fuera de vista`, { bg: 'rgba(220,38,38,0.92)', fg: '#FFF', font: '700 11px system-ui, sans-serif' });
    }

    _lluvia(dt) {
      const ctx = this.ctx, W = this.W, H = this.H;
      while (this.gotas.length < 160) this.gotas.push({ x: this.rng() * W, y: this.rng() * H, v: 500 + this.rng() * 300 });
      ctx.fillStyle = 'rgba(15,23,42,0.16)'; ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = 'rgba(203,213,225,0.45)'; ctx.lineWidth = 1;
      ctx.beginPath();
      for (const g of this.gotas) {
        g.y += g.v * dt; g.x -= g.v * 0.25 * dt;
        if (g.y > H) { g.y = -10; g.x = this.rng() * (W + 60); }
        ctx.moveTo(g.x, g.y); ctx.lineTo(g.x + 3, g.y - 12);
      }
      ctx.stroke();
    }
  }

  global.Animador = Animador;
})(window);
