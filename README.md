# Registro de Asistencia

Aplicación web para registrar la asistencia de participantes a talleres. No necesita servidor, instalación ni base de datos: los datos se guardan en el `localStorage` del navegador.

## Cómo usarla

Abra `index.html` con doble clic.

## Funciones

- Alta, edición y borrado de registros, con validación y control de duplicados (documento, taller y fecha).
- Filtros por taller y fecha.
- Resumen de asistencia y reporte por taller.
- Diseño adaptable a pantallas pequeñas, con tema claro u oscuro según el sistema.

## Estructura

```
.
├── index.html      Marcado de la interfaz
├── css/
│   └── style.css   Tokens de diseño y estilos
├── js/
│   └── script.js   Lógica de la aplicación, organizada por capas
├── README.md
└── CLAUDE.md       Guía técnica para el desarrollo
```

## Datos

Los registros pertenecen al navegador y equipo donde se crearon. Si se borran los datos de navegación, se pierden.
