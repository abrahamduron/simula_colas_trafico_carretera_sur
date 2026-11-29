# Plan de Desarrollo e Implementación — Simulador de Colas CA-5 Sur (v3)

**Proyecto:** Simulador de Colas y Tráfico Vehicular en la Carretera CA-5 Sur (Tramo Loarque – Germania / km 5)  
**Asignatura:** IS-910 Teoría de la Simulación • UNAH • Noviembre 2026  
**Stack Tecnológico Definido:** Next.js (React + Tailwind CSS) + FastAPI (Python 3 + SimPy + NumPy) + SQLite  

---

## 1. Resumen Ejecutivo y Estado Actual

Se ha completado con éxito la primera fase exploratoria mediante la entrega del **prototipo de flujo frontend**, el cual permitió validar visual y conceptualmente:
- La identidad visual oficial con los recursos de [`ui_assets_simulador_ca5_sur`](file:///home/aduron/Proyectos/simula_colas_trafico_carretera_sur/documentacion/ui_assets_simulador_ca5_sur) (banner institucional, favicon, logotipo artístico y los 6 botones temáticos de acción vial).
- El flujo de pantallas: **Inicio / Bienvenida** (con los botones `COMENZAR`, `AYUDA` y `SOBRE SIMULATRAFFIC`), **Simulador en Vivo** con animación de carretera (El Tizatillo, Puente Germania, Rotonda Loarque, vehículos diferenciados y banderillero), **Comparador de Escenarios**, **Verificación Analítica**, **Historial de Corridas** y **Tutorial**.
- La aplicabilidad directa de la Teoría de Colas (notación de Kendall $M/M/c$) y simulación de eventos discretos (DES).

El objetivo actual es **retomar el plan maestro de desarrollo**, resolviendo con precisión científica las áreas no explicitadas de la propuesta para garantizar que el modelo matemático y la aplicación web completa cumplan con los más altos estándares de fidelidad operativa y calidad de software.

---

## 2. Análisis y Soluciones a las Mejoras Sugeridas al Modelo

Para asegurar que el modelo matemático y la simulación se apeguen estrictamente a la realidad y a la propuesta aprobada, se establecen las siguientes soluciones técnicas para cada uno de los 6 puntos analizados:

### 2.1 Periodicidad de las Retenciones por Obra ($T_{RET} = 20\text{ min}$)
* **Problema:** La propuesta fija la duración del cierre en $T_{RET} = 20\text{ min}$ con tasa de servicio nula ($TS = 0$), pero no especifica la duración de la ventana de paso libre antes de la siguiente detención.
* **Solución Técnica:**
  - En la operativa real de la DNVT para calzadas reducidas a un solo carril compartido, los agentes aplican un **ciclo de alternancia simétrica**: mientras el sentido evaluado es retenido por 20 minutos ($TS = 0$), el sentido opuesto avanza durante 20 minutos; luego se invierte la prioridad y el sentido evaluado dispone de una ventana de desfogue de paso libre de $T_{PASO} = 20\text{ min}$.
  - El motor implementará un ciclo periódico compuesto: $[T_{RET} = 20\text{ min (detenido)}, T_{PASO} = 20\text{ min (paso)}]$.
  - El parámetro $T_{PASO}$ quedará expuesto y configurable en el backend y en la configuración avanzada de la UI (nominal: 20 min, rango: 5 a 60 min) para permitir calibraciones basadas en los aforos cronometrados en campo (§6.1).

### 2.2 Tiempo de Verde en Intersecciones ($TV \in [30, 120]\text{ s}$)
* **Problema:** La variable de entrada $TV$ figura en el diccionario (§5) para representar el verde semafórico (30 a 120 s), pero la propuesta analítica no incluye una ecuación cerrada que altere $TS$.
* **Solución Técnica (Conforme a la instrucción):**
  - $TV$ estará **100 % integrada en la interfaz de usuario (slider con rango 30 a 120 s), en el esquema de validación DTO de FastAPI y en la tabla de persistencia SQLite**, registrándose en cada corrida.
  - Para no distorsionar las fórmulas de Kendall analíticas del informe (§4), **en esta etapa $TV$ no alterará el cálculo matemático de $TS$**, preservando intactos los resultados teóricos de referencia.
  - Se dejará estructurado un método desacoplado en el motor (`aplicar_factor_semaforico(TS, TV)`) documentado para cuando el equipo decida activarlo en futuras calibraciones.

### 2.3 Microbloqueos por Transporte Público ($PB \in [0, 30]\%$)
* **Problema:** La propuesta describe que los autobuses urbanos e interurbanos provocan microbloqueos recurrentes debido a la carencia de bahías de parada en Loarque y Germania, pero no define su duración ni distribución estocástica.
* **Solución Técnica:**
  - Cuando una entidad es clasificada como autobús (probabilidad proporcional a $PB$), al arribar a la zona de parada genera una retención local de servicio modelada como una variable estocástica con distribución **exponencial de media $\mu_{parada} = 20\text{ segundos}$** (tiempo estándar de ascenso/descenso rápido observado en campo).
  - Si $PB = 0\%$, no hay penalización (lo que permite validar los casos analíticos ideales $M/M/1$ y $M/M/2$).
  - La duración media de microbloqueo quedará como un parámetro de calibración en el backend.

### 2.4 Perturbación por Incidentes Viales ($IN$, Booleano)
* **Problema:** La propuesta establece $IN$ como booleano (Sí/No) con probabilidad $p$ y tiempo de despeje probabilístico, sin detallar valores numéricos.
* **Solución Técnica:**
  - Si $IN = \text{Falso}$, no se generan incidentes (garantizando convergencia matemática en pruebas unitarias).
  - Si $IN = \text{Verdadero}$:
    - **Tasa de ocurrencia:** Se modela como un proceso de Poisson secundario con una probabilidad por hora de simulación $p = 0.30$ (30 % de probabilidad de ocurrencia durante la ventana de hora pico matutina).
    - **Tiempo de despeje:** Variable aleatoria con distribución exponencial con media $\mu_{despeje} = 15\text{ minutos}$ (tiempo medio de asistencia y retiro de un vehículo averiado por la grúa/policía vial).
    - **Efecto operativo:** Inhabilita temporalmente 1 carril activo ($NC = NC - 1$) durante el intervalo del incidente, contrayendo la capacidad de despacho.

### 2.5 Calibración de Parámetros en Escenarios 1 y 3 (§6.2)
* **Problema:** En el texto descriptivo de los Escenarios 1 y 3 no se especifican explícitamente $TLL$ ni $TS$, ni el número de carriles en el Escenario 3.
* **Solución Técnica (Adopción de valores de referencia):**
  - Para permitir una comparación científica válida y estandarizada entre los tres escenarios sobre una misma línea base de demanda:
    - **Escenario 1 (Situación Actual en Obra con Retenciones):** $TLL = 900\text{ veh/h}$, $TS = 1,200\text{ veh/h}$, $NC = 1\text{ carril}$, $T_{RET} = 20\text{ min}$ (con $TS = 0$), $PB = 15\%$, $PP = 20\%$.
    - **Escenario 2 (Carril Reversible sin Cierres):** $TLL = 900\text{ veh/h}$, $TS = 1,200\text{ veh/h}$, $NC = 2\text{ carriles}$, $T_{RET} = 0\text{ min}$, $PB = 15\%$, $PP = 20\%$.
    - **Escenario 3 (Condiciones Adversas):** $TLL = 900\text{ veh/h}$, $TS = 1,200\text{ veh/h}$, $NC = 1\text{ carril}$ (calzada reducida), $LLU = \text{Sí}$ (castigo del 20 % en $TS \Rightarrow TS_{ef} = 960\text{ veh/h}$), $PP = 30\%$, $IN = \text{Sí}$.
  - Los valores quedan fijados como presets exactos en la aplicación, permitiendo evaluar el impacto neto de cada medida.

### 2.6 Tratamiento del Número de Carriles ($NC = 3$) vs Solución Analítica
* **Problema:** El diccionario de variables admite $NC \in [1, 3]$ carriles, pero la propuesta solo formula las expresiones analíticas cerradas para $NC = 1$ ($M/M/1$) y $NC = 2$ ($M/M/2$).
* **Solución Técnica:**
  - El motor estocástico SimPy soporta $NC = 3$ de manera nativa mediante servidores en paralelo (`simpy.Resource(capacity=3)`).
  - En la interfaz de usuario, la pestaña de **Verificación Analítica Teórica** evaluará y comparará contra las fórmulas teóricas exclusivamente cuando $NC = 1$ o $NC = 2$.
  - Si el usuario selecciona $NC = 3$, el panel analítico mostrará una nota informativa transparente:  
    > *"Para NC = 3 carriles, los indicadores se obtienen exclusivamente mediante la simulación estocástica de eventos discretos (DES), dado que las referencias analíticas teóricas de la propuesta (§4) están delimitadas para regímenes M/M/1 y M/M/2"*.

---

## 3. Preparación del Entorno de Desarrollo en Linux Fedora (Fedora 45 / 46)

El sistema anfitrión es **Fedora Linux (x86_64)** con los gestores `dnf` y `dnf5`. Actualmente no se encuentran instalados `node` ni `npm`, y el intérprete Python predeterminado del sistema es 3.15 (versión rawhide muy reciente que aún carece de wheels precompilados para librerías científicas como `numpy` o `pydantic-core`).

### 3.1 Instalación de Node.js y npm (para el Frontend en Next.js)

Se proporcionan dos alternativas oficiales:

#### Opción A: Instalación mediante el gestor oficial DNF / DNF5 (Recomendada a nivel de sistema)
En una terminal ejecutar:
```bash
# Con dnf5 o dnf:
sudo dnf install -y nodejs npm

# Verificar la instalación:
node -v   # Debe mostrar v20.x o superior
npm -v    # Debe mostrar v10.x o superior
```

#### Opción B: Instalación mediante NVM (Node Version Manager, sin requerir permisos root)
Si se prefiere aislar versiones de Node por usuario:
```bash
curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.40.1/install.sh | bash
source ~/.bashrc
nvm install --lts
node -v
npm -v
```

### 3.2 Configuración del Entorno de Python para el Backend (Python 3.12)
Para garantizar compatibilidad con `simpy`, `numpy`, `fastapi`, `pydantic` y `pytest`:
```bash
# 1. Instalar Python 3.12 y herramientas de compilación
sudo dnf install -y python3.12 python3.12-devel

# 2. Crear el entorno virtual en la carpeta backend:
cd /home/aduron/Proyectos/simula_colas_trafico_carretera_sur
mkdir -p backend
python3.12 -m venv backend/venv

# 3. Activar y actualizar pip:
source backend/venv/bin/activate
pip install --upgrade pip setuptools wheel
```

---

## 4. Arquitectura de Software Definitiva en 3 Capas

Conforme a la **Guía de Arquitectura y Desarrollo** y la elección confirmada de **Next.js**:

```mermaid
flowchart TD
  subgraph Capa1["Capa 1: Frontend (Next.js 14+ / React + Tailwind CSS)"]
    UI_Home["Pantalla Bienvenida (Comenzar / Ayuda / Sobre)"]
    UI_Sim["Simulador en Vivo (Canvas Carretera + Sliders + KPIs)"]
    UI_Comp["Comparador Escenarios (30 Réplicas + IC 95%)"]
    UI_Val["Validación Analítica (M/M/1 y M/M/2)"]
    UI_Hist["Historial SQLite"]
    UI_Help["Tutorial / Ayuda"]
    ClientAPI["Cliente HTTP (Fetch / Axios)"]
  end

  subgraph Capa2["Capa 2: Backend (FastAPI + SimPy + NumPy)"]
    Endpoints["Controladores REST (/api/simular, /api/corridas, etc.)"]
    DTO["Validación DTOs Pydantic (ParametrosSimulacionDTO)"]
    Engine["Motor DES SimPy (Reloj RE, Poisson, FIFO)"]
    Strategy["Patrón Strategy (Normal, Reversible, Retención)"]
    Stats["Módulo Estadístico (30 Réplicas, t-Student, IC 95%)"]
  end

  subgraph Capa3["Capa 3: Persistencia (SQLite / SQL)"]
    Repo["Patrón Repository (CorridaRepository)"]
    DB[("Base de Datos SQLite (simulador.db)")]
  end

  UI_Home --> UI_Sim
  UI_Sim --> ClientAPI
  UI_Comp --> ClientAPI
  UI_Val --> ClientAPI
  UI_Hist --> ClientAPI
  ClientAPI --> Endpoints
  Endpoints --> DTO
  DTO --> Engine
  Engine --> Strategy
  Engine --> Stats
  Endpoints --> Repo
  Repo --> DB
```

### Estructura de Directorios del Repositorio:
```
simula_colas_trafico_carretera_sur/
├── backend/
│   ├── app/
│   │   ├── api/             # Endpoints FastAPI (simulacion, corridas, estrategias)
│   │   ├── core/            # Motor SimPy, reloj RE, generadores aleatorios y réplicas
│   │   ├── strategies/      # Patrón Strategy (Normal, Reversible, Retencion)
│   │   ├── repositories/    # Patrón Repository (consultas SQLite)
│   │   └── models/          # DTOs Pydantic y modelos relacionales
│   ├── tests/               # Pruebas unitarias de convergencia analítica (pytest)
│   ├── requirements.txt     # Dependencias fijadas (fastapi, simpy, numpy, uvicorn)
│   └── main.py              # Punto de entrada del servidor FastAPI (puerto 8000)
├── frontend/
│   ├── public/
│   │   └── assets/          # SVGs y PNGs oficiales del kit de UI
│   ├── src/
│   │   ├── app/             # Páginas Next.js (/, /simulador, /comparador, /ayuda, /sobre)
│   │   ├── components/      # Componentes UI (RoadCanvas, KpiCard, ActionButton, Sliders)
│   │   └── services/        # Cliente API hacia FastAPI
│   ├── package.json
│   ├── tailwind.config.js
│   └── next.config.js
├── documentacion/           # Propuesta aprobada, Guía de Arquitectura, Assets UI
├── prototipo_frontend/      # Prototipo visual interactivo previo (referencia)
├── iniciar_simulador.sh     # Script auxiliar de prueba local
└── README.md                # Manual técnico de instalación y despliegue
```

---

## 5. Contrato de API REST (FastAPI) y Persistencia SQLite

### Endpoints Principales:
| Método | Ruta | Descripción | Payload / Parámetros | Respuesta |
| :--- | :--- | :--- | :--- | :--- |
| `POST` | `/api/simular` | Ejecuta una simulación DES con los parámetros dados. | `ParametrosSimulacionDTO` | `ResultadoSimulacionDTO` (UT, LC, TE, TR, serie) |
| `POST` | `/api/estrategia/reversible` | Atajo que fuerza $NC = 2$ en sentido prioritario. | `ParametrosSimulacionDTO` | `ResultadoSimulacionDTO` |
| `POST` | `/api/estrategia/retencion` | Atajo que fuerza $TS = 0$ durante $T_{RET} = 20\text{ min}$. | `ParametrosSimulacionDTO` | `ResultadoSimulacionDTO` |
| `POST` | `/api/comparar` | Ejecuta $N = 30$ réplicas para los 3 escenarios oficiales. | Opcional: semillas base | Resumen con medias e IC 95 % para TE y TR |
| `POST` | `/api/corridas` | Guarda una corrida en SQLite (`CorridaRepository`). | Datos de corrida y métricas | `{"id": int, "status": "guardado"}` |
| `GET` | `/api/corridas` | Lista el historial de corridas registradas. | Filtros opcionales | Lista de corridas ordenadas por fecha |
| `GET` | `/api/corridas/{id}` | Obtiene el detalle completo y serie temporal de una corrida. | `id: int` | Detalle de la corrida |
| `DELETE` | `/api/corridas/{id}` | Elimina un registro de la bitácora SQLite. | `id: int` | `{"status": "eliminado"}` |
| `GET` | `/api/defaults` | Retorna los valores base y rangos de las variables. | Ninguno | Diccionario con rangos de §5 |

---

## 6. Plan de Implementación por Fases

### Fase 0 — Configuración del Entorno y Estructura del Repositorio
- Instalar Node.js y npm en Fedora mediante `dnf`/`dnf5` (o NVM).
- Configurar el entorno virtual Python 3.12 en `backend/venv` e instalar dependencias: `fastapi`, `uvicorn`, `simpy`, `numpy`, `pydantic`, `pytest`.
- Inicializar ramas de trabajo según GitHub Flow: `main`, `feature/motor-simpy`, `feature/api-sqlite`, `feature/ui-dashboard`.
- **Criterio de Aceptación:** `node -v`, `npm -v`, y `python -c "import simpy, fastapi, numpy"` ejecutan sin advertencias ni errores.

### Fase 1 — Motor de Simulación en SimPy y Verificación Analítica (`feature/motor-simpy`)
- #### [NEW] `backend/app/core/motor.py`: Motor DES con llegadas de Poisson, tiempos de servicio exponenciales, cola FIFO y reloj maestro $RE$.
- #### [NEW] `backend/app/strategies/`:
  - `estrategia_base.py`: Interfaz abstracta `EstrategiaControlVial`.
  - `estrategia_normal.py`: $NC$ configurado por el usuario.
  - `estrategia_reversible.py`: Asignación dinámica de 2 carriles en franja pico matutina (5:30 a 8:00 a. m.).
  - `estrategia_retencion.py`: Bloqueo cíclico de calzada con $TS = 0$ durante $T_{RET} = 20\text{ min}$ y desfogue durante $T_{PASO} = 20\text{ min}$.
- #### [NEW] `backend/app/core/perturbaciones.py`:
  - Penalización por pendiente a transporte pesado ($PP$) hasta $2.5\times$ el tiempo de paso.
  - Microbloqueos de paradas de autobús sin bahía ($PB$) con media de 20 s.
  - Reducción de capacidad por lluvia intensa ($LLU$) del 20 %.
  - Incidentes aleatorios ($IN$) con probabilidad $p = 0.30$ y despeje estocástico medio de 15 min.
- #### [NEW] `backend/app/core/replicas.py`: Ejecución de $N = 30$ réplicas independientes con semillas pseudoaleatorias controladas y cálculo de intervalos de confianza al 95 % mediante distribución t-Student.
- #### [NEW] `backend/tests/test_validacion_analitica.py`: Suite con `pytest` que verifica rigurosamente:
  - Ejemplo 1 ($M/M/1$): $TLL = 900$, $TS = 1,200 \Rightarrow UT = 0.75$, $LC \approx 2.25\text{ veh}$, $TE \approx 9.00\text{ s}$, $TR \approx 6.15\text{ min}$.
  - Ejemplo 2 ($M/M/2$): $TLL = 900$, $TS = 1,200 \Rightarrow UT = 0.375$, $LC \approx 0.12\text{ veh}$, $TE \approx 0.49\text{ s}$, $TR \approx 6.01\text{ min}$.
  - Retención por obra: Verificación de acumulación transitoria de $\Delta LC = 300\text{ vehículos}$ durante los 20 min de retención.
- **Criterio de Aceptación:** `pytest` pasa al 100 % con todas las aserciones dentro de los intervalos de confianza teóricos.

### Fase 2 — API REST, Validación DTO y Persistencia SQLite (`feature/api-sqlite`)
- #### [NEW] `backend/app/models/dtos.py`: Esquemas Pydantic con validación de rangos estrictos (§5):
  - $TLL \in [600, 2400]$, $TS \in [1000, 1600]$, $NC \in [1, 3]$, $T_{RET} \in [0, 30]$, $PB \in [0, 30]$, $PP \in [0, 40]$, $TV \in [30, 120]$.
- #### [NEW] `backend/app/repositories/corrida_repository.py`: Clase de acceso a SQLite (`simulador.db`) para guardar corrida, listar historial, consultar por ID y borrar registros.
- #### [NEW] `backend/app/api/rutas.py` y `backend/main.py`: Endpoints REST documentados en OpenAPI/Swagger (`/docs`) con soporte de CORS para `localhost:3000`.
- **Criterio de Aceptación:** Pruebas de integración con `httpx`/`pytest` verificando que los endpoints responden con códigos 200 y validaciones 422 legibles.

### Fase 3 — Base del Proyecto Next.js y Componentes de Interfaz (`feature/ui-dashboard`)
- Inicializar la aplicación Next.js con TypeScript y Tailwind CSS en la carpeta `frontend/`.
- Copiar los recursos visuales del kit (`documentacion/ui_assets_simulador_ca5_sur/assets/`) a `frontend/public/assets/`.
- Configurar paleta de tokens viales en `tailwind.config.js` (#0A2540, #10B981, #F59E0B, #EF4444, #3B82F6, #8B5CF6, #475569).
- #### [NEW] `frontend/src/services/api.ts`: Cliente HTTP tipado con TypeScript que conecta con el backend FastAPI.
- #### [NEW] Componentes base:
  - `Header`: Logotipo banner, estado de conexión con el backend y navegación.
  - `ActionButton`: Botones que renderizan los SVGs del kit con estados de hover, disabled, active y loading.
  - `Sliders/Switches`: Controles con límites y visualización en tiempo real.
  - `KpiCard`: Tarjetas de métricas ($UT, LC, TE, TR$) con semáforos de saturación vial.
- **Criterio de Aceptación:** `npm run build` compila con éxito y los componentes cargan sin errores de linting.

### Fase 4 — Vistas Dinámicas del Simulador Web
- **Pantalla de Inicio / Bienvenida (`/`):** Portada con el logotipo artístico circular, texto introductorio de la CA-5 Sur y los tres botones principales: `COMENZAR`, `AYUDA` y `SOBRE SIMULATRAFFIC`.
- **Pantalla del Simulador en Vivo (`/simulador`):**
  - Lienzo animado de la carretera (El Tizatillo km 5, Puente Germania, Rotonda Loarque, banderillero con ALTO/SIGA, autos, buses y rastras).
  - Panel de control de parámetros reactivos y los 6 botones de estrategia vial.
  - Reloj maestro de simulación $RE$ en formato HH:MM:SS y multiplicador de velocidad (1x a 30x).
  - Gráfica de evolución temporal de la cola $LC(t)$ con áreas sombreadas de retención de obra.
- **Pantalla de Comparador de Escenarios (`/comparador`):**
  - Tarjetas de los Escenarios 1, 2 y 3.
  - Gráficas de barras con intervalos de confianza al 95 % (t-Student) para $TE$ y $TR$.
- **Pantalla de Verificación Analítica (`/validacion`):**
  - Tabla comparativa entre los cálculos teóricos $M/M/1$ y $M/M/2$ vs los resultados simulados.
- **Pantalla de Historial SQLite (`/historial`):**
  - Tabla de registros guardados en SQLite con opción de exportación a JSON/CSV.
- **Pantalla de Ayuda y Tutorial (`/ayuda`):**
  - Guía explicativa paso a paso del uso del simulador y catálogo de botones del kit.
- **Pantalla Sobre SimulaTraffic (`/sobre`):**
  - Justificación de la problemática vial, impactos del proyecto y créditos universitarios.
- **Criterio de Aceptación:** Navegación fluida y reactiva en todas las pantallas con comunicación completa hacia el backend.

### Fase 5 — Pruebas de Integración y Calidad (End-to-End)
- Pruebas E2E del flujo completo: Configurar parámetros $\rightarrow$ Iniciar simulación $\rightarrow$ Monitorear KPIs $\rightarrow$ Guardar en SQLite $\rightarrow$ Consultar historial $\rightarrow$ Ejecutar 30 réplicas en comparador.
- Pruebas de robustez para régimen inestable ($UT \ge 1.0$) mostrando la advertencia vial correspondiente sin que el sistema falle.
- Creación de script de un solo comando (`iniciar_proyecto.sh`) para levantar concurrentemente el backend (FastAPI en :8000) y el frontend (Next.js en :3000).

### Fase 6 — Experimentación, Informe y Preparación de la Defensa
- Ejecución formal de los 3 escenarios oficiales $\times 30$ réplicas estocásticas para extraer las tablas de resultados consolidadas.
- Generación de gráficas de alta resolución para el informe final de la asignatura.
- Documentación técnica completa en `README.md` (arquitectura, comandos de instalación, manual de usuario y guion del video tutorial de defensa).

---

## 7. Plan de Verificación y Validación

### Pruebas Automatizadas:
```bash
# Backend (Pruebas unitarias y convergencia analítica):
cd backend && pytest -v tests/test_validacion_analitica.py

# Frontend (Linting y compilación de producción):
cd frontend && npm run lint && npm run build
```

### Verificación Manual Paso a Paso:
1. **Validación M/M/1:** Enviar $TLL = 900$, $TS = 1,200$, $NC = 1$. Verificar que $UT = 75.0\%$, $TE \approx 9.00\text{ s}$, $TR \approx 6.15\text{ min}$.
2. **Validación M/M/2:** Enviar $TLL = 900$, $TS = 1,200$, $NC = 2$. Verificar que $UT = 37.5\%$, $TE \approx 0.49\text{ s}$, $TR \approx 6.01\text{ min}$.
3. **Retención de Obra:** Activar retención de 20 min. Comprobar que durante el lapso de servicio cero se acumulan aproximadamente 300 vehículos en cola ($\Delta LC = 900 \times \frac{20}{60} = 300$) y el tiempo de viaje se eleva a más de 26 min.
4. **Persistencia SQLite:** Guardar corrida y verificar que se visualiza en la bitácora con su ID, fecha y métricas correctas.
5. **Navegación:** Comprobar que los botones `COMENZAR`, `AYUDA` y `SOBRE SIMULATRAFFIC` redirigen de inmediato a sus respectivas vistas.
