# Metria · Endoscopia digestiva

PWA para pacientes y médicos: turnos de endoscopia (el paciente pide, el médico confirma), preparación,
riesgo del paciente, controles, tratamiento sugerido copiado de LUMEN y entrega segura de estudios.
Los complementos (metabolismo, cuerpo, corazón, laboratorio y plan integral) están apagados con `complementos: false` en `js/config.js`: el código y los datos siguen.
JavaScript sin dependencias ni compilación (módulos ES nativos). Funciona en móvil, tablet y PC, y en
varios equipos a la vez (sincronización en vivo).

## Probarla

```bash
python3 -m http.server 8907
```

y abrir <http://localhost:8907>. Sin Firebase configurado arranca en **modo demostración**: datos de
ejemplo ficticios, botones para entrar como paciente o médica, reloj adelantable para probar los
vencimientos, y sincronización entre pestañas del mismo navegador.

Producción: ver [INSTALAR.md](INSTALAR.md).

## Qué calcula (js/engine)

| Módulo | Contenido | Fuente |
|---|---|---|
| `riesgo.js` | Preguntas de salud y riesgo del paciente (verde, amarilla, naranja, roja) con ASA orientativa, interconsultas, estudios y recaudos. «No lo sé» nunca cuenta como «no» | ASA 2020, ESGE/ESGENA 2015, BSG/ESGE 2021, AHA/ACC 2024, GLP-1 multisociedad 2024, STOP-BANG |
| `colon.js` · `veda.js` | Portada, sin registrarse: «¿te corresponde una colonoscopia / una endoscopia alta?». No guardan nada | Protocolo HRU 24-12-2026 (borrador), USPSTF 2021, USMSTF, ACG 2021/2022, ESGE, MAPS III 2025, Baveno VI, NCCN 2025. Agregados fuera del protocolo: dolor de estómago (ACG 2017) y familiar con cáncer gástrico (AGA 2025) |
| `prioridad.js` | Qué tan pronto hacer el estudio: síntomas (según la orden, si el médico los confirmó) y lo que informa LUMEN | NICE NG12 |
| `anthro.js` | IMC (OMS), TMB Mifflin-St Jeor / Harris-Benedict / Katch-McArdle, GET por actividad, % de grasa CUN-BAE y RFM, cintura/talla, cintura/cadera, cintura ALAD, superficie corporal, proteínas | Publicaciones originales de cada fórmula |
| `labs.js` | CKD-EPI 2021 sin raza, KDIGO, LDL Sampson/NIH y Friedewald, no-HDL, HOMA-IR, TyG, TG/HDL, FIB-4, Lp(a), estado glucémico ADA | Inker NEJM 2021, Sampson JAMA Cardiol 2020, ADA 2026 |
| `risk.js` | **PREVENT** (AHA) 10 y 30 años: ECV total, aterosclerótica e insuficiencia cardíaca; Framingham 2008; categoría clínica; potenciadores; objetivo de LDL; presión AHA/ACC 2025; síndrome metabólico; FINDRISC; "¿y si…?" | Khan, Circulation 2024; guías AHA/ACC HTA 2025 y dislipemias 2026 |
| `obesity.js` | Edmonton (EOSS) y obesidad clínica/preclínica | Comisión Lancet Diabetes Endocrinol 2025 |
| `glp1.js` | Solo muestra planes ya indicados por un médico: calendario de dosis, olvidos y alarmas. No evalúa candidatos ni sugiere fármacos | Prospectos |
| `vigilancia.js` · `calendario.js` | Próximo control de VEDA / VCC: el que informa LUMEN (desde 1.11.0) y, en los estudios cargados antes, el intervalo por hallazgo (provisorio con el presuntivo, definitivo con la anatomía patológica de cada frasco), proyección a 10 años y avisos 30 días antes | ESGE 2020 (pospolipectomía), USMSTF 2020, ESGE 2019 (Lynch y poliposis), USMSTF 2016 y ESGE/ESDO 2019 (cáncer operado), ECCO 2017, ESGE Barrett 2023, MAPS III 2025, ACG 2022. Mismos plazos que LUMEN 0.3.25; se prueban con `jsc -m pruebas/vigilancia-test.js` |

Las pruebas (`pruebas/motor-test.js`) verifican PREVENT contra el paquete de referencia `preventr`
y Framingham contra los ejemplos del artículo original.

## Seguridad y datos (Ley 25.326, 26.529, 17.132)

- Dos ingresos separados (pacientes / profesionales). Los profesionales quedan pendientes hasta que el titular verifica la matrícula.
- Reglas de Firebase por persona (`reglas-firebase.json`); el médico solo carga estudios a pacientes con identidad verificada.
- Estudios: bosquejo borroso en la lista; el archivo se trae a pedido tras un aviso de contenido sensible; se borra 72 h después de que el paciente lo abre o descarga por primera vez (o a los 30 días si nunca lo abre, o a la 3.ª descarga); registro de accesos visible para el paciente.
- La indicación de medicación la hace el médico: el paciente ve dosis solo cuando su médico confirma el plan.
- Cierre de sesión por inactividad, contraseñas ≥ 10 caracteres (≥ 12 para profesionales), correo verificado.
- Textos legales: **modelo a revisar por un abogado matriculado**.

## Librerías de terceros

- [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) 1.4.4 (MIT), desde cdnjs, para dibujar el QR del ticket.
- [jsQR](https://github.com/cozmo/jsQR) 1.4.0 (Apache-2.0), en `js/vendor/`, para leer QR con la cámara en iPhone/Safari.
