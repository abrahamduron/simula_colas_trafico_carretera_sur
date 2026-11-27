# Kit de Componentes UI y Recursos Gráficos
## Simulador de Colas y Tráfico CA-5 Sur (Tramo Loarque – Germania / km 5)
**Asignatura:** IS-910 Teoría de la Simulación • UNAH • Noviembre 2026

Este paquete contiene todos los recursos visuales e iconográficos diseñados específicamente para el desarrollo del frontend del simulador, conforme a la **Guía de Arquitectura y Desarrollo** (Capa 1: Next.js / React + Tailwind CSS o Streamlit).

---

### 1. Estructura de Archivos en este Paquete

#### Logotipos e Identidad de Marca:
* `logo_simulador_ca5_sur_banner.svg` & `.png`: Logotipo horizontal completo con escudo vial, tipografía corporativa y badge de estado DES. Ideal para el Header / Barra de Navegación superior.
* `logo_simulador_ca5_sur_icon.svg` & `.png`: Ícono cuadrado estilizado para Favicon, avatar de aplicación móvil/web y botón de inicio.
* `logo_simulador_ca5_sur_artistic.png`: Badge circular en alta definición para la pantalla de bienvenida (Splash Screen) o portada de manuales.

#### Botones Operativos y de Estrategia Vial (Componentes Individuales):
1. **`btn_iniciar_simulacion.svg` & `.png` (Verde Esmeralda - #10B981)**
   * *Acción:* Iniciar simulación de eventos discretos en SimPy.
   * *Endpoint Backend asociado:* `POST /api/simular`
2. **`btn_carril_reversible.svg` & `.png` (Ámbar Vial - #F59E0B)**
   * *Acción:* Activar estrategia de carril reversible (NC = 2 en sentido prioritario).
   * *Endpoint Backend asociado:* `POST /api/estrategia/reversible`
3. **`btn_retencion_obra.svg` & `.png` (Rojo Tráfico - #EF4444)**
   * *Acción:* Activar cierre temporal por construcción de ampliación (TS = 0 durante TRET = 20 min).
   * *Endpoint Backend asociado:* `POST /api/estrategia/retencion`
4. **`btn_guardar_sqlite.svg` & `.png` (Azul Tecnológico - #3B82F6)**
   * *Acción:* Registrar corrida y métricas de desempeño en base de datos SQLite.
   * *Patrón Backend asociado:* `CorridaRepository.guardar()`
5. **`btn_comparar_escenarios.svg` & `.png` (Púrpura Analítico - #8B5CF6)**
   * *Acción:* Abrir tablero comparativo de escenarios (1: Obra vs 2: Reversible vs 3: Lluvia/Pesados).
6. **`btn_restablecer.svg` & `.png` (Gris Pizarra - #475569)**
   * *Acción:* Reiniciar parámetros a valores base del aforo en campo.

---

### 2. Guía de Uso en React / Next.js + Tailwind CSS

#### Opción A: Usar directamente como imágenes SVG/PNG:
```tsx
import Image from 'next/image';

export function ActionButtons() {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      <button onClick={() => runSimPy()} className="transition transform hover:scale-105 active:scale-95">
        <Image src="/assets/btn_iniciar_simulacion.svg" alt="Iniciar" width={320} height={64} />
      </button>
      
      <button onClick={() => applyReversibleLane()} className="transition transform hover:scale-105 active:scale-95">
        <Image src="/assets/btn_carril_reversible.svg" alt="Carril Reversible" width={320} height={64} />
      </button>
    </div>
  );
}
```

#### Opción B: Código nativo Tailwind CSS equivalente:
```tsx
// Botón Iniciar Simulación
<button className="flex items-center gap-3 w-full max-w-xs px-4 py-3 rounded-xl bg-gradient-to-r from-emerald-500 to-emerald-700 text-white font-bold shadow-lg hover:from-emerald-600 hover:to-emerald-800 transition-all">
  <span className="p-2 rounded-full bg-white/20">▶</span>
  <div className="text-left">
    <div className="text-sm font-bold">Iniciar Simulación</div>
    <div className="text-xs text-emerald-100 font-normal">Ejecutar motor SimPy (DES)</div>
  </div>
</button>

// Botón Carril Reversible
<button className="flex items-center gap-3 w-full max-w-xs px-4 py-3 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 text-white font-bold shadow-lg hover:from-amber-600 hover:to-amber-700 transition-all">
  <span className="p-2 rounded-full bg-white/20">⇄</span>
  <div className="text-left">
    <div className="text-sm font-bold">Carril Reversible (NC = 2)</div>
    <div className="text-xs text-amber-100 font-normal">Estrategia flujo prioritario</div>
  </div>
</button>
```

---

### 3. Guía de Uso en Streamlit (Python)

Si implementas la interfaz rápida en Streamlit, puedes usar los botones nativos o renderizar los componentes:
```python
import streamlit as st

# Header con el logo
st.image("logo_simulador_ca5_sur_banner.png", use_container_width=True)

# Layout de botones de estrategia
col1, col2 = st.columns(2)
with col1:
    if st.button("▶ Iniciar Simulación", type="primary", use_container_width=True):
        st.session_state.ejecutar = True
with col2:
    if st.button("⇄ Carril Reversible (NC = 2)", use_container_width=True):
        st.session_state.carriles = 2
```
