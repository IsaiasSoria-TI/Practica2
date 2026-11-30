# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Proyecto

Sistema de registro de asistencia a talleres: alta, edición y borrado de participantes, filtros por taller y fecha, y reporte de asistencia. Identificadores, comentarios y textos de la interfaz están en español.

Restricciones del encargo:

- El código de la aplicación va solo en `index.html`, `style.css` y `script.js`.
- Sin base de datos; la persistencia es `localStorage`.

La aplicación se abre con doble clic en `index.html` (`file://`). Por eso `script.js` es un script clásico con `defer` dentro de una IIFE: los módulos ES y `fetch` de archivos locales no funcionan así.

## Comandos

No hay build, dependencias, linter ni pruebas automatizadas en el repositorio.

- Ejecutar: `start index.html` (PowerShell).
- Comprobar sintaxis: `node --check script.js`.
- Verificar cambios: probar en el navegador. Como la IIFE no expone nada global, las pruebas deben pasar por el DOM y `localStorage`.

## Arquitectura

`script.js` está dividido en capas numeradas: `CONFIG` → `Utilidades` → `Repositorio` (localStorage) → `Validador` → `Servicio` (filtros y reportes, sin DOM) → `Vista` (DOM) → `Controlador` (estado y eventos).

El estado vive en `Controlador.registros` e `idEditado`. Toda modificación pasa por `persistir()`, que actualiza la memoria solo si `Repositorio.guardar` tuvo éxito y luego vuelve a renderizar todo con `actualizar()`. El evento `storage` recarga los datos cuando cambian en otra pestaña.

Cada registro es una asistencia plana (`id, documento, nombre, email, taller, fecha, estado`), no hay una entidad participante separada. La unicidad es `documento + taller + fecha`. El reporte se calcula sobre los registros ya filtrados.

## Acoplamientos que hay que respetar

**Agregar o cambiar un campo** afecta a varios sitios:

- `CAMPOS`, que gobierna normalización, validación, lectura y carga del formulario y el orden del foco en errores.
- Una regla en `Validador.reglas` con el mismo nombre.
- En `index.html`, un control cuyo `id` y `name` sean el nombre del campo, más un `<small id="error-<campo>">`.
- La tabla: `<thead>` en el HTML y `Vista.renderizarListado`.
- **Datos existentes:** `Repositorio.esRegistroValido` exige todos los `CAMPOS` como texto no vacío. Un campo nuevo sin migración hace que los registros ya guardados se descarten como dañados (queda copia en `CONFIG.CLAVE_RESPALDO`, y el siguiente guardado sobrescribe la clave principal).

**Talleres:** el catálogo es `CONFIG.TALLERES`. Filtros y reporte añaden además los talleres presentes en datos antiguos (`Servicio.talleres`), pero el validador solo acepta los del catálogo.

**Estados:** no basta con editar `CONFIG.ESTADOS`. `Servicio.resumir` cuenta `'Presente'` y trata todo lo demás como ausente, y el CSS depende de las clases `etiqueta-<estado en minúsculas>`.

**Elementos del DOM:** `Vista.elementos` se llena a partir de la lista de ids en `Vista.iniciar`; un elemento nuevo debe añadirse ahí.

## Convenciones

- Los datos del usuario se insertan con `textContent`, nunca con `innerHTML`.
- Las fechas son cadenas `AAAA-MM-DD` en hora local y se comparan como texto. No usar `toISOString()`, que convierte a UTC y puede cambiar el día; usar `Utilidades.hoy()`.
