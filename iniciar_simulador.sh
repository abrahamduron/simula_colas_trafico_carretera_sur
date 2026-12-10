#!/usr/bin/env bash
# =============================================================================
# Script de inicio rápido del Prototipo Web — Simulador CA-5 Sur (UNAH IS-910)
# =============================================================================

PORT=8000
DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/simulador_trafico_mvp" && pwd)"

echo "======================================================================="
echo "   SIMULADOR DE COLAS
 VEHICULARES CA-5 SUR — TRAMO LOARQUE - KM 5     "
echo "   Teoría de la Simulación • UNAH • Grupo 4                            "
echo "======================================================================="
echo ""
echo "Servidor web activo en:"
echo "👉 http://localhost:${PORT}"
echo ""
echo "Presiona Ctrl + C para detener el servidor."
echo "======================================================================="

python3 -m http.server "$PORT" --directory "$DIR"
