# Simulador de Colas Vehiculares · CA-5 Sur (Loarque – km 5, Tegucigalpa)

Proyecto del curso **IS-910 Teoría de la Simulación** (UNAH) · **Grupo #4**: Henry Santos, Jorge Cantarero, Abraham Durón · Docente: Ing. Ricardo López.

Simula la cola de vehículos en el tramo Loarque – km 5 de la carretera CA-5 Sur usando **teoría de colas** (modelo M/M/c) y **simulación de eventos discretos**, y compara tres escenarios de gestión del tráfico.

---

## 1. Cómo ejecutarlo

Requiere solo `python3` (sirve archivos estáticos; no hay compilación).

```bash
./iniciar_simulador.sh      # abre un servidor en http://localhost:8000
```

Equivale a `python3 -m http.server 8000 --directory simulador_trafico_mvp`. Para usar `file://` también funciona, pero se recomienda el servidor.

> **Estado actual:** MVP 100 % en el navegador (HTML + CSS + JavaScript). La arquitectura final prevista (Next.js + FastAPI + SimPy + SQLite) está en `implementation_plan.md`; el motor JS actual es la referencia que ese backend deberá reproducir.

---

## 2. Estructura del proyecto

```
.
├── iniciar_simulador.sh          # arranque rápido (servidor estático)
├── implementation_plan.md        # plan por fases hacia Next.js + FastAPI + SimPy
├── documentacion/                # Propuesta G4, Guía de arquitectura, assets UI
└── simulador_trafico_mvp/        # ← el simulador
    ├── index.html                # pantallas (pestañas) y paneles
    ├── css/estilos.css
    ├── assets/                   # logos y botones (kit UI)
    └── js/
        ├── modelo.js             # MOTOR: fórmulas + simulación de eventos discretos
        ├── app.js                # CONTROLADOR: UI, eventos, comparativo, historial
        ├── animacion.js          # VISTA: dibujo en canvas de la carretera y vehículos
        ├── graficas.js           # VISTA: gráficas (líneas y barras con IC 95 %)
        └── vendor/katex/         # render de fórmulas LaTeX (local, sin internet)
```

### Ramas de Git

| Rama | Contenido |
|---|---|
| `main` | Versión integrada (incluye todo lo siguiente). |
| `mejoras_cantarero` | Mejoras al modelo: ciclo de retención `TRET`/`TPASO`, `NC` limitado a [1, 2], panel analítico en vivo. |
| `Mejoras_finales_cantarero` | Pulido final: fórmulas con KaTeX, gráfica de cola con mensaje de ayuda, carril reversible siempre visible, ajustes de animación. |
| `Mejoras_henry` | Reestructuracion plan de implementación, creación del readmen con datos técnicos y explicación detallada del entorno y desarrollo del simulador, asi como, el aspecto del modelo matematico. |

---

## 3. Arquitectura (3 capas dentro del navegador)

```mermaid
flowchart LR
  UI["index.html + app.js<br/>(Controlador)"] -->|parámetros| M["modelo.js<br/>(Motor de simulación)"]
  M -->|estado y métricas| UI
  UI --> A["animacion.js<br/>(canvas)"]
  UI --> G["graficas.js<br/>(gráficas)"]
  UI <--> S[("localStorage<br/>historial de corridas")]
```

- **Modelo (`modelo.js`)**: no sabe nada de la pantalla. Recibe parámetros y devuelve estado/métricas. Es la parte que se portará a SimPy.
- **Controlador (`app.js`)**: lee sliders, ejecuta la simulación, actualiza tablas, avisos de estabilidad y el historial.
- **Vistas (`animacion.js`, `graficas.js`)**: solo *dibujan* lo que el motor calculó; no calculan tráfico.
- **Patrón Strategy**: la política de gestión (`normal`, `reversible`, `retencion`) se define en `ESTRATEGIAS`; cada una decide cuántos carriles hay y si hay retenciones.

---

## 4. El modelo matemático (sin cambios respecto a la Propuesta G4)

Sistema **M/M/c**: llegadas de Poisson, servicio exponencial, cola **FIFO**.

| Sigla | Significado | Rango |
|---|---|---|
| `TLL` | Tasa de llegada (veh/h) | 600 – 2400 |
| `TS` | Tasa de servicio por carril (veh/h) | 1000 – 1600 |
| `NC` | Carriles habilitados | **1 – 2** |
| `TRET` | Retención por obra (min, con `TS = 0`) | 0 – 30 |
| `TPASO` | Paso libre entre retenciones (min) | 5 – 60 |
| `PB`, `PP` | % buses / % pesados | 0–30 / 0–40 |
| `LLU` | Lluvia (reduce `TS` 20 %) | Sí / No |
| `IN` | Incidentes | Sí / No |
| `TV` | Tiempo de verde (se registra, **no altera `TS`**) | 30 – 120 s |

Fórmulas:

- Utilización: `UT = TLL / (NC · TS)`  (debe ser < 1 para que exista régimen estable)
- **M/M/1**: `LC = UT² / (1 − UT)`
- **M/M/2**: `P0 = [1 + a + a² / (2(1 − UT))]⁻¹`, `LC = P0 · a² · UT / [2 (1 − UT)²]`, con `a = TLL/TS`
- Ley de Little: `TE = LC / TLL`
- Tiempo de recorrido: `TR = T_libre + TE` (`T_libre = 5 km / 50 km/h = 6 min`); con retención `TR = T_libre + TE + TRET`
- Cola extra por retención: `ΔLC = TLL × (TRET / 60)`

**Validación:** con `TLL = 900`, `TS = 1200` el simulador debe dar:

| Caso | UT | LC | TE | TR |
|---|---|---|---|---|
| M/M/1 (NC=1) | 75 % | 2.25 veh | 9.00 s | 6.15 min |
| M/M/2 (NC=2) | 37.5 % | 0.1227 veh | 0.49 s | 6.008 min |

Estos valores se calculan en vivo en la pestaña *Validación* y se contrastan con la simulación.

### Decisiones de diseño relevantes

- **`NC` máximo = 2**: el tercer carril existe solo en el puente y todo el trayecto está en obra; el sentido capital→sur es solo decorativo.
- **`TV` desacoplado**: `aplicarFactorSemaforico(TS, TV)` devuelve `TS` sin cambios, para no alterar las fórmulas aprobadas. Cuando el equipo defina un modelo de semáforo, solo se cambia esa función.
- **Supuestos editables** (`SUPUESTOS`): pesado = 2.5× tiempo de paso; micro-bloqueo de bus exponencial (media 20 s); incidente con p = 0.30 por hora y despeje exponencial (media 15 min) que bloquea un carril.

---

## 5. Lógica interna del simulador (`class Simulacion`)

Es una **simulación de eventos discretos**: el reloj salta de evento en evento (no avanza en pasos fijos).

1. **Lista de eventos** = *min-heap* ordenado por tiempo (`ListaEventos`).
2. **Eventos**: `llegada`, `fin_servicio`, `ret_inicio`, `ret_fin`, `inc_inicio`, `inc_fin`.
3. **Estado** (§5 de la Propuesta): `NV` vehículos en el tramo, `EC` estado de cada carril (Libre / Ocupado / Retenido / Cerrado), `RE` reloj maestro.
4. **Ciclo de cada evento** (`avanzarHasta`): extraer el siguiente evento → acumular áreas de cola/ocupación hasta ese instante → procesarlo → intentar servir (`_intentarServicio`).
5. **Llegadas**: tiempo entre llegadas exponencial de media `3600/TLL`; cada vehículo es liviano, bus o pesado según `PB` y `PP`.
6. **Servicio**: exponencial de media `3600/TS` s; ×2.5 si es pesado; + micro-bloqueo exponencial si es bus. La lluvia reduce `TS` un 20 %.
7. **Retención** (estrategia `retencion`): la corrida empieza con un cierre (`TS = 0`) de `TRET` min, luego `TPASO` min de paso libre, y se repite el ciclo hasta terminar la franja.
8. **Incidentes**: cada hora simulada ocurre uno con probabilidad 0.30; bloquea un carril el tiempo de despeje.
9. **Aleatoriedad reproducible**: generador `mulberry32` con **semilla**; misma semilla = mismos resultados.
10. **Métricas** (`resultados()`): `UT` y `LC` son **promedios ponderados en el tiempo** (áreas acumuladas); `TE` es el promedio de espera por vehículo **sin** el tiempo retenido; `TRET_s` se mide aparte; `TR = T_libre + TE + TRET`.

**Franja simulada:** hora pico 5:30–8:00 (2.5 h) u hora valle 11:00–13:00. Estrategia **reversible**: `NC = 2` si la franja cae en el pico matutino, de lo contrario `NC = 1`.

---

## 6. Componentes y pantallas

| Pestaña | Función |
|---|---|
| Inicio | Bienvenida y accesos. |
| Simulador | Controles, animación de carretera con vehículos (livianos, buses, pesados), semáforo de estado por carril, KPIs y gráfica de cola `LC(t)` con sombreado de retenciones. |
| Escenarios | Carga los presets 1–3 en el simulador. |
| Comparador | Barras de `TE` y `TR` con IC 95 % de los 3 escenarios. |
| Validación | Tablas analíticas (§4) y panel de la configuración actual. |
| SQLite | Historial de corridas (hoy en `localStorage`, clave `sim_ca5_sur_corridas_sqlite`, máx. 50). |
| Ayuda / Sobre | Tutorial y descripción del proyecto. |

Además: aviso automático de **régimen inestable** (`UT ≥ 1`, considerando el factor del ciclo de retención `TPASO/(TRET+TPASO)`) y fórmulas renderizadas con KaTeX.

---

## 7. ¿Cómo se llega a la comparación de los 3 escenarios?

**Respuesta corta:** los valores **no están escritos de antemano ni se generan "después"**. Son resultados que el propio simulador calcula **en el momento en que abres la pestaña Comparador**, ejecutando cada escenario con el mismo motor.

**Paso a paso** (`ejecutarComparativaEscenarios` en `app.js`):

1. Al abrir la pestaña *Comparador* se dispara el cálculo.
2. Para cada escenario definido en `ESCENARIOS` (`modelo.js`) se llama a `ejecutarReplicas(params, 30)`.
3. `ejecutarReplicas` corre **30 simulaciones completas e independientes** (franja de 2.5 h) del mismo escenario, cambiando la semilla en cada una (`semilla + i·7919`).
4. De cada réplica se toma el valor medio (`TE`, `TR`, `UT`, `LC`...). Con las 30 se calcula la **media** y el **intervalo de confianza al 95 %** (t de Student, `n−1` grados de libertad).
5. Las barras de la gráfica son esas medias, y las líneas de error son el IC 95 %.

**Por qué son comparables:** los tres escenarios comparten la misma demanda y capacidad base (`TLL = 900`, `TS = 1200`, franja pico) y difieren solo en la gestión/condiciones:

| Escenario | Configuración | Qué representa |
|---|---|---|
| **1 · Obra** | `NC = 1`, `TRET = 20`, `TPASO = 20` (retención) | Situación actual crítica con cierres cíclicos. |
| **2 · Reversible** | `NC = 2`, sin retenciones | Gestión optimizada con carril reversible. |
| **3 · Adverso** | `NC = 1`, lluvia, 30 % pesados, incidentes | Peores condiciones operativas. |

**Resultado típico** (varía levemente con la semilla): Esc. 2 ≈ 0.5 s de espera y ≈ 6.0 min de recorrido; Esc. 1 y Esc. 3 muy superiores. El orden esperado `TE(Esc.2) < TE(Esc.1)` y `TE(Esc.3) > TE(Esc.2)` se cumple.

> Los valores analíticos (fórmulas cerradas) se muestran en *Validación* y sirven como **referencia teórica**; el comparativo usa **simulación**, y la validación consiste en comprobar que ambos coinciden en los casos M/M/1 y M/M/2.

---

## 8. Pruebas realizadas

Sobre la rama `mejoras_cantarero` se ejecutaron 48 comprobaciones en navegador (todas aprobadas): fórmulas analíticas, límites de `NC` y `TPASO`, simulación vs. teoría (M/M/1 y M/M/2), Ley de Little, ciclo de retención (duración y separación de ventanas), efecto de buses/pesados/lluvia/incidentes, orden de los escenarios, y comportamiento de la interfaz sin errores de JavaScript.

---