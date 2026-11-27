/* =============================================================================
 * Gráficas ligeras en <canvas> (sin dependencias externas).
 * ========================================================================== */
(function (global) {
  'use strict';

  const FUENTE = '600 11px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

  function prepararCanvas(canvas) {
    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(10, rect.width), h = Math.max(10, rect.height);
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    }
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    return { ctx, w, h };
  }

  function escalaAgradable(max) {
    if (max <= 0) return 1;
    const exp = Math.pow(10, Math.floor(Math.log10(max)));
    const f = max / exp;
    const nice = f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10;
    return nice * exp;
  }

  function fmt(v) {
    if (Math.abs(v) >= 1000) return v.toLocaleString('es-HN', { maximumFractionDigits: 0 });
    if (Math.abs(v) >= 100) return v.toFixed(0);
    if (Math.abs(v) >= 10) return v.toFixed(1);
    return v.toFixed(2);
  }

  /**
   * Gráfica de líneas.
   * @param {HTMLCanvasElement} canvas
   * @param {{series:{nombre:string,color:string,datos:number[][],relleno?:boolean}[],
   *          sombras?:number[][], xMax:number, xFmt:(x:number)=>string, yTitulo?:string}} cfg
   */
  function lineas(canvas, cfg) {
    const { ctx, w, h } = prepararCanvas(canvas);
    const m = { l: 44, r: 12, t: 26, b: 26 };
    const pw = w - m.l - m.r, ph = h - m.t - m.b;
    let yMax = 1;
    for (const s of cfg.series) for (const d of s.datos) yMax = Math.max(yMax, d[1]);
    yMax = escalaAgradable(yMax * 1.1);
    const xMax = Math.max(1, cfg.xMax);
    const X = (x) => m.l + (x / xMax) * pw;
    const Y = (y) => m.t + ph - (y / yMax) * ph;

    // Sombras (p. ej. ventanas de retención)
    if (cfg.sombras) {
      ctx.fillStyle = 'rgba(239, 68, 68, 0.14)';
      for (const [a, b] of cfg.sombras) ctx.fillRect(X(a), m.t, Math.max(1, X(b) - X(a)), ph);
    }

    // Rejilla
    ctx.font = FUENTE; ctx.textBaseline = 'middle';
    ctx.strokeStyle = 'rgba(148,163,184,0.12)'; ctx.fillStyle = '#94A3B8'; ctx.lineWidth = 1;
    for (let i = 0; i <= 4; i++) {
      const y = m.t + (ph * i) / 4;
      ctx.beginPath(); ctx.moveTo(m.l, y); ctx.lineTo(w - m.r, y); ctx.stroke();
      ctx.textAlign = 'right'; ctx.fillText(fmt(yMax * (1 - i / 4)), m.l - 6, y);
    }
    ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    for (let i = 0; i <= 5; i++) {
      const x = (xMax * i) / 5;
      ctx.fillText(cfg.xFmt ? cfg.xFmt(x) : fmt(x), X(x), h - m.b + 7);
    }

    // Series
    for (const s of cfg.series) {
      if (!s.datos.length) continue;
      if (s.relleno) {
        const g = ctx.createLinearGradient(0, m.t, 0, m.t + ph);
        g.addColorStop(0, s.color + '55'); g.addColorStop(1, s.color + '00');
        ctx.beginPath(); ctx.moveTo(X(s.datos[0][0]), Y(0));
        for (const d of s.datos) ctx.lineTo(X(d[0]), Y(d[1]));
        ctx.lineTo(X(s.datos[s.datos.length - 1][0]), Y(0)); ctx.closePath();
        ctx.fillStyle = g; ctx.fill();
      }
      ctx.beginPath();
      s.datos.forEach((d, i) => (i ? ctx.lineTo(X(d[0]), Y(d[1])) : ctx.moveTo(X(d[0]), Y(d[1]))));
      ctx.strokeStyle = s.color; ctx.lineWidth = 2; ctx.lineJoin = 'round'; ctx.stroke();
    }

    // Leyenda
    let lx = m.l; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    for (const s of cfg.series) {
      ctx.fillStyle = s.color; ctx.fillRect(lx, 9, 14, 3);
      ctx.fillStyle = '#CBD5E1'; ctx.fillText(s.nombre, lx + 19, 11);
      lx += ctx.measureText(s.nombre).width + 40;
    }
    if (cfg.sombras && cfg.sombras.length) {
      ctx.fillStyle = 'rgba(239,68,68,0.5)'; ctx.fillRect(lx, 5, 12, 12);
      ctx.fillStyle = '#CBD5E1'; ctx.fillText('Retención (TS = 0)', lx + 17, 11);
    }
    if (cfg.yTitulo) {
      ctx.save(); ctx.translate(11, m.t + ph / 2); ctx.rotate(-Math.PI / 2);
      ctx.textAlign = 'center'; ctx.fillStyle = '#64748B'; ctx.fillText(cfg.yTitulo, 0, 0); ctx.restore();
    }
  }

  /**
   * Barras con intervalo de confianza 95 %.
   * @param {{titulo:string, unidad:string, items:{etiqueta:string,color:string,media:number,ic:number[]}[],
   *          referencia?:{valor:number, etiqueta:string}}} cfg
   */
  function barrasIC(canvas, cfg) {
    const { ctx, w, h } = prepararCanvas(canvas);
    const m = { l: 50, r: 14, t: 34, b: 34 };
    const pw = w - m.l - m.r, ph = h - m.t - m.b;
    let yMax = 0;
    for (const it of cfg.items) yMax = Math.max(yMax, it.ic[1], it.media);
    if (cfg.referencia) yMax = Math.max(yMax, cfg.referencia.valor);
    yMax = escalaAgradable(yMax * 1.12 || 1);
    const Y = (y) => m.t + ph - (Math.max(0, y) / yMax) * ph;

    ctx.font = '700 12px system-ui, sans-serif'; ctx.fillStyle = '#E2E8F0';
    ctx.textAlign = 'left'; ctx.textBaseline = 'top';
    ctx.fillText(cfg.titulo, 10, 9);
    ctx.font = FUENTE; ctx.fillStyle = '#64748B'; ctx.textAlign = 'right';
    ctx.fillText(cfg.unidad, w - 10, 11);

    ctx.strokeStyle = 'rgba(148,163,184,0.12)'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#94A3B8';
    for (let i = 0; i <= 4; i++) {
      const y = m.t + (ph * i) / 4;
      ctx.beginPath(); ctx.moveTo(m.l, y); ctx.lineTo(w - m.r, y); ctx.stroke();
      ctx.fillText(fmt(yMax * (1 - i / 4)), m.l - 6, y);
    }

    const n = cfg.items.length, slot = pw / n, bw = Math.min(64, slot * 0.55);
    cfg.items.forEach((it, i) => {
      const cx = m.l + slot * i + slot / 2;
      const g = ctx.createLinearGradient(0, Y(it.media), 0, Y(0));
      g.addColorStop(0, it.color); g.addColorStop(1, it.color + '66');
      ctx.fillStyle = g;
      const top = Y(it.media);
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(cx - bw / 2, top, bw, Y(0) - top, [6, 6, 0, 0]);
      else ctx.rect(cx - bw / 2, top, bw, Y(0) - top);
      ctx.fill();
      // Barra de error (IC 95 %)
      ctx.strokeStyle = '#F8FAFC'; ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(cx, Y(it.ic[0])); ctx.lineTo(cx, Y(it.ic[1]));
      ctx.moveTo(cx - 8, Y(it.ic[0])); ctx.lineTo(cx + 8, Y(it.ic[0]));
      ctx.moveTo(cx - 8, Y(it.ic[1])); ctx.lineTo(cx + 8, Y(it.ic[1]));
      ctx.stroke();
      ctx.fillStyle = '#F8FAFC'; ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
      ctx.font = '700 11px system-ui, sans-serif';
      ctx.fillText(fmt(it.media), cx, Math.min(Y(it.ic[1]), top) - 4);
      ctx.font = FUENTE; ctx.fillStyle = '#94A3B8'; ctx.textBaseline = 'top';
      ctx.fillText(it.etiqueta, cx, h - m.b + 8);
    });

    if (cfg.referencia) {
      const y = Y(cfg.referencia.valor);
      ctx.setLineDash([5, 4]); ctx.strokeStyle = '#38BDF8'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(m.l, y); ctx.lineTo(w - m.r, y); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = '#38BDF8'; ctx.textAlign = 'right'; ctx.textBaseline = 'bottom';
      ctx.fillText(cfg.referencia.etiqueta, w - m.r, y - 3);
    }
  }

  global.Graficas = { lineas, barrasIC };
})(window);
