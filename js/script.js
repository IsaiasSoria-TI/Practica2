/**
 * Sistema de registro de asistencia.
 *
 * Capas (de abajo hacia arriba):
 *   1. CONFIG       Catálogos y constantes.
 *   2. Utilidades   Funciones auxiliares puras.
 *   3. Repositorio  Persistencia en localStorage.
 *   4. Validador    Reglas de validación de entradas.
 *   5. Servicio     Filtros y reportes (sin acceso al DOM).
 *   6. Vista        Renderizado y lectura del DOM.
 *   7. Controlador  Estado y eventos.
 */
(() => {
  'use strict';

  /* ================= 1. CONFIG ================= */

  const CONFIG = Object.freeze({
    CLAVE_ALMACENAMIENTO: 'asistencia.registros.v1',
    CLAVE_RESPALDO: 'asistencia.registros.respaldo',
    // Para agregar o quitar talleres basta con editar esta lista.
    TALLERES: Object.freeze([
      'Programación Web',
      'Bases de Datos',
      'Diseño UX/UI',
      'Robótica',
      'Inglés Técnico',
    ]),
    ESTADOS: Object.freeze(['Presente', 'Ausente']),
    FECHA_MINIMA: '2020-01-01',
  });

  const CAMPOS = Object.freeze(['documento', 'nombre', 'email', 'taller', 'fecha', 'estado']);

  /* ================= 2. Utilidades ================= */

  const Utilidades = {
    generarId() {
      if (window.crypto?.randomUUID) return window.crypto.randomUUID();
      return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
    },

    /** Fecha local en formato AAAA-MM-DD (toISOString usaría UTC y podría cambiar el día). */
    hoy() {
      const ahora = new Date();
      const mes = String(ahora.getMonth() + 1).padStart(2, '0');
      const dia = String(ahora.getDate()).padStart(2, '0');
      return `${ahora.getFullYear()}-${mes}-${dia}`;
    },

    esFechaReal(texto) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(texto)) return false;
      const [anio, mes, dia] = texto.split('-').map(Number);
      const fecha = new Date(anio, mes - 1, dia);
      return fecha.getFullYear() === anio && fecha.getMonth() === mes - 1 && fecha.getDate() === dia;
    },

    formatearFecha(texto) {
      return texto.split('-').reverse().join('/');
    },

    /** Iniciales de las dos primeras palabras del nombre. */
    iniciales(nombre) {
      return nombre.split(' ').slice(0, 2).map((palabra) => [...palabra][0] ?? '').join('').toUpperCase();
    },

    porcentaje(parte, total) {
      return total === 0 ? '—' : `${Math.round((parte / total) * 100)}%`;
    },

    /** Recorta y unifica espacios; el correo se guarda en minúsculas. */
    normalizar(datos) {
      const limpio = {};
      CAMPOS.forEach((campo) => {
        limpio[campo] = String(datos[campo] ?? '').trim().replace(/\s+/g, ' ');
      });
      limpio.nombre = limpio.nombre.normalize('NFC');
      limpio.email = limpio.email.toLowerCase();
      return limpio;
    },
  };

  /* ================= 3. Repositorio ================= */

  const Repositorio = {
    /** Comprueba la estructura de un registro leído del almacenamiento. */
    esRegistroValido(registro) {
      return Boolean(registro)
        && ['id', ...CAMPOS].every((c) => typeof registro[c] === 'string' && registro[c] !== '')
        && CONFIG.ESTADOS.includes(registro.estado)
        && Utilidades.esFechaReal(registro.fecha);
    },

    /** @returns {{registros: object[], aviso: string}} */
    cargar() {
      let crudo;
      try {
        crudo = localStorage.getItem(CONFIG.CLAVE_ALMACENAMIENTO);
      } catch (error) {
        console.error('localStorage no disponible', error);
        return { registros: [], aviso: 'El navegador bloquea el almacenamiento local: los datos no se podrán guardar.' };
      }
      if (crudo === null) return { registros: [], aviso: '' };

      let datos = null;
      try {
        datos = JSON.parse(crudo);
      } catch (error) {
        console.error('Datos almacenados ilegibles', error);
      }

      const registros = Array.isArray(datos) ? datos.filter((r) => this.esRegistroValido(r)) : [];
      if (Array.isArray(datos) && registros.length === datos.length) {
        return { registros, aviso: '' };
      }

      // Se conserva una copia antes de que un guardado posterior sobrescriba los datos dañados.
      try {
        localStorage.setItem(CONFIG.CLAVE_RESPALDO, crudo);
      } catch (error) {
        console.error('No se pudo crear el respaldo', error);
      }
      return {
        registros,
        aviso: `Se encontraron datos dañados y fueron omitidos. Copia original en la clave "${CONFIG.CLAVE_RESPALDO}".`,
      };
    },

    /** @returns {boolean} true si se guardó correctamente. */
    guardar(registros) {
      try {
        localStorage.setItem(CONFIG.CLAVE_ALMACENAMIENTO, JSON.stringify(registros));
        return true;
      } catch (error) {
        console.error('No se pudo guardar', error);
        return false;
      }
    },
  };

  /* ================= 4. Validador ================= */

  const Validador = {
    reglas: {
      documento(valor) {
        if (!valor) return 'El documento es obligatorio.';
        if (!/^\d{6,12}$/.test(valor)) return 'Use solo números, entre 6 y 12 dígitos.';
        return '';
      },
      nombre(valor) {
        if (!valor) return 'El nombre es obligatorio.';
        if (valor.length < 3 || valor.length > 60) return 'Debe tener entre 3 y 60 caracteres.';
        if (!/^[\p{L}\p{M}]+(?:[ '’.-]+[\p{L}\p{M}]+)*\.?$/u.test(valor)) {
          return 'Use solo letras, espacios, puntos, guiones o apóstrofos.';
        }
        return '';
      },
      email(valor) {
        if (!valor) return 'El correo es obligatorio.';
        if (valor.length > 80 || !/^[^\s@]+@[^\s@.]+(\.[^\s@.]+)*\.[^\s@.]{2,}$/.test(valor)) {
          return 'Ingrese un correo válido (ej.: nombre@dominio.com).';
        }
        return '';
      },
      taller(valor) {
        return CONFIG.TALLERES.includes(valor) ? '' : 'Seleccione un taller.';
      },
      fecha(valor) {
        if (!valor) return 'Ingrese una fecha completa.';
        if (!Utilidades.esFechaReal(valor)) return 'La fecha no es válida.';
        if (valor < CONFIG.FECHA_MINIMA) {
          return `La fecha no puede ser anterior al ${Utilidades.formatearFecha(CONFIG.FECHA_MINIMA)}.`;
        }
        if (valor > Utilidades.hoy()) return 'No se puede registrar asistencia en una fecha futura.';
        return '';
      },
      estado(valor) {
        return CONFIG.ESTADOS.includes(valor) ? '' : 'Seleccione el estado de asistencia.';
      },
    },

    validarCampo(campo, datos) {
      return this.reglas[campo](datos[campo]);
    },

    /**
     * Valida un registro completo, incluida la regla de duplicados.
     * @returns {object} Mapa campo -> mensaje; vacío si todo es válido.
     */
    validar(datos, registros, idEditado) {
      const errores = {};
      CAMPOS.forEach((campo) => {
        const mensaje = this.validarCampo(campo, datos);
        if (mensaje) errores[campo] = mensaje;
      });

      const duplicado = registros.some((r) => r.id !== idEditado
        && r.documento === datos.documento
        && r.taller === datos.taller
        && r.fecha === datos.fecha);

      if (!errores.documento && duplicado) {
        errores.documento = 'Este documento ya está registrado en ese taller y fecha.';
      }
      return errores;
    },
  };

  /* ================= 5. Servicio ================= */

  const Servicio = {
    /** Talleres del catálogo más los presentes en datos antiguos (si se quitó alguno). */
    talleres(registros) {
      return [...new Set([...CONFIG.TALLERES, ...registros.map((r) => r.taller)])];
    },

    /** Aplica los filtros y ordena por fecha (más reciente primero) y nombre. */
    filtrar(registros, { taller, fecha }) {
      return registros
        .filter((r) => (!taller || r.taller === taller) && (!fecha || r.fecha === fecha))
        .sort((a, b) => b.fecha.localeCompare(a.fecha) || a.nombre.localeCompare(b.nombre, 'es'));
    },

    resumir(registros) {
      const presentes = registros.filter((r) => r.estado === 'Presente').length;
      return {
        total: registros.length,
        presentes,
        ausentes: registros.length - presentes,
        porcentaje: Utilidades.porcentaje(presentes, registros.length),
        unicos: new Set(registros.map((r) => r.documento)).size,
      };
    },

    reportePorTaller(registros, talleres) {
      return talleres.map((taller) => ({
        taller,
        ...this.resumir(registros.filter((r) => r.taller === taller)),
      }));
    },
  };

  /* ================= 6. Vista ================= */

  // Los datos del usuario se insertan siempre con textContent, nunca con innerHTML (evita XSS).
  const Vista = {
    elementos: {},
    temporizador: null,

    iniciar() {
      const ids = [
        'formulario', 'titulo-formulario', 'boton-guardar', 'boton-cancelar', 'filtro-taller',
        'filtro-fecha', 'boton-limpiar', 'alcance-reporte', 'total-registros', 'total-presentes',
        'total-ausentes', 'total-porcentaje', 'total-unicos', 'cuerpo-reporte', 'contador-listado',
        'contenedor-listado', 'cuerpo-listado', 'listado-vacio', 'dialogo-eliminar',
        'mensaje-dialogo', 'notificacion', 'aviso-almacenamiento',
      ];
      ids.forEach((id) => {
        this.elementos[id] = document.getElementById(id);
      });

      const { formulario } = this.elementos;
      this.agregarOpciones(formulario.elements.taller, CONFIG.TALLERES);
      this.agregarOpciones(formulario.elements.estado, CONFIG.ESTADOS);
      formulario.elements.fecha.min = CONFIG.FECHA_MINIMA;
    },

    agregarOpciones(select, valores) {
      valores.forEach((valor) => select.add(new Option(valor, valor)));
    },

    crear(etiqueta, texto = '', clase = '') {
      const elemento = document.createElement(etiqueta);
      elemento.textContent = texto;
      if (clase) elemento.className = clase;
      return elemento;
    },

    actualizarFiltroTalleres(talleres) {
      const select = this.elementos['filtro-taller'];
      const actual = select.value;
      select.length = 1; // conserva "Todos los talleres"
      this.agregarOpciones(select, talleres);
      select.value = talleres.includes(actual) ? actual : '';
    },

    leerFiltros() {
      return {
        taller: this.elementos['filtro-taller'].value,
        fecha: this.elementos['filtro-fecha'].value,
      };
    },

    limpiarFiltros() {
      this.elementos['filtro-taller'].value = '';
      this.elementos['filtro-fecha'].value = '';
    },

    leerFormulario() {
      const { formulario } = this.elementos;
      return Object.fromEntries(CAMPOS.map((c) => [c, formulario.elements[c].value]));
    },

    mostrarError(campo, mensaje) {
      const control = this.elementos.formulario.elements[campo];
      control.setAttribute('aria-invalid', String(Boolean(mensaje)));
      document.getElementById(`error-${campo}`).textContent = mensaje;
    },

    mostrarErrores(errores) {
      CAMPOS.forEach((campo) => this.mostrarError(campo, errores[campo] || ''));
      const primero = CAMPOS.find((campo) => errores[campo]);
      if (primero) this.elementos.formulario.elements[primero].focus();
    },

    /** Deja el formulario en modo "alta". `valores` permite conservar campos. */
    reiniciarFormulario(valores = {}) {
      const { formulario } = this.elementos;
      formulario.reset();
      formulario.elements.fecha.max = Utilidades.hoy();
      formulario.elements.fecha.value = valores.fecha || Utilidades.hoy();
      formulario.elements.taller.value = valores.taller || '';
      this.mostrarErrores({});
      this.modoEdicion(false);
    },

    cargarEnFormulario(registro) {
      const { formulario } = this.elementos;
      this.mostrarErrores({});
      CAMPOS.forEach((campo) => {
        formulario.elements[campo].value = registro[campo];
      });
      formulario.elements.fecha.max = Utilidades.hoy();
      this.modoEdicion(true);
      formulario.scrollIntoView({ block: 'nearest' });
      formulario.elements.documento.focus();
    },

    modoEdicion(activo) {
      this.elementos['titulo-formulario'].textContent = activo ? 'Editar participante' : 'Registrar participante';
      this.elementos['boton-guardar'].textContent = activo ? 'Guardar cambios' : 'Registrar';
      this.elementos['boton-cancelar'].hidden = !activo;
      this.elementos.formulario.closest('.panel').classList.toggle('editando', activo);
    },

    renderizarListado(registros, totalSinFiltrar) {
      const filas = registros.map((registro) => {
        const fila = document.createElement('tr');

        // El avatar es decorativo: el nombre completo ya aparece a su lado.
        const avatar = this.crear('span', Utilidades.iniciales(registro.nombre), 'avatar');
        avatar.setAttribute('aria-hidden', 'true');
        const datosParticipante = document.createElement('div');
        datosParticipante.append(
          this.crear('span', registro.nombre, 'nombre'),
          this.crear('span', registro.email, 'correo'),
        );
        const contenido = this.crear('div', '', 'participante');
        contenido.append(avatar, datosParticipante);
        const participante = this.crear('td', '', 'celda-participante');
        participante.append(contenido);

        const asistencia = document.createElement('td');
        asistencia.dataset.etiqueta = 'Asistencia';
        asistencia.append(this.crear('span', registro.estado, `etiqueta etiqueta-${registro.estado.toLowerCase()}`));

        const acciones = document.createElement('div');
        acciones.className = 'acciones-fila';
        [
          ['editar', 'Editar', 'boton boton-pequeno'],
          ['eliminar', 'Eliminar', 'boton boton-pequeno boton-peligro'],
        ].forEach(([accion, texto, clase]) => {
          const boton = this.crear('button', texto, clase);
          boton.type = 'button';
          boton.dataset.accion = accion;
          boton.dataset.id = registro.id;
          boton.setAttribute('aria-label', `${texto} a ${registro.nombre}`);
          acciones.append(boton);
        });
        const celdaAcciones = this.crear('td', '', 'celda-acciones');
        celdaAcciones.append(acciones);

        // data-etiqueta da el rótulo de cada dato cuando la tabla se muestra como tarjetas.
        const celda = (etiqueta, texto) => {
          const elemento = this.crear('td', texto);
          elemento.dataset.etiqueta = etiqueta;
          return elemento;
        };

        fila.append(
          participante,
          celda('Documento', registro.documento),
          celda('Taller', registro.taller),
          celda('Fecha', Utilidades.formatearFecha(registro.fecha)),
          asistencia,
          celdaAcciones,
        );
        return fila;
      });

      this.elementos['cuerpo-listado'].replaceChildren(...filas);
      this.elementos['contador-listado'].textContent = `Mostrando ${registros.length} de ${totalSinFiltrar} registros.`;
      this.elementos['contenedor-listado'].hidden = registros.length === 0;
      this.elementos['listado-vacio'].hidden = registros.length > 0;
      this.elementos['listado-vacio'].textContent = totalSinFiltrar === 0
        ? 'Aún no hay participantes registrados.'
        : 'Ningún registro coincide con los filtros seleccionados.';
    },

    renderizarReporte(resumen, porTaller, { taller, fecha }) {
      const alcance = [
        taller && `taller "${taller}"`,
        fecha && `fecha ${Utilidades.formatearFecha(fecha)}`,
      ].filter(Boolean);
      this.elementos['alcance-reporte'].textContent = alcance.length
        ? `Filtrado por ${alcance.join(' y ')}.`
        : 'Incluye todos los registros.';

      this.elementos['total-registros'].textContent = resumen.total;
      this.elementos['total-presentes'].textContent = resumen.presentes;
      this.elementos['total-ausentes'].textContent = resumen.ausentes;
      this.elementos['total-porcentaje'].textContent = resumen.porcentaje;
      this.elementos['total-unicos'].textContent = resumen.unicos;

      const filas = porTaller.map((item) => {
        const fila = document.createElement('tr');
        const cifras = [
          ['Registros', item.total],
          ['Presentes', item.presentes],
          ['Ausentes', item.ausentes],
        ].map(([etiqueta, valor]) => {
          const celda = this.crear('td', String(valor), 'numero');
          celda.dataset.etiqueta = etiqueta;
          return celda;
        });
        fila.append(this.crear('td', item.taller), ...cifras, this.crearMedidor(item));
        return fila;
      });
      this.elementos['cuerpo-reporte'].replaceChildren(...filas);
    },

    /** Celda con barra y porcentaje. La barra es decorativa: el valor va en texto. */
    crearMedidor({ presentes, total, porcentaje }) {
      const relleno = this.crear('span', '', 'medidor-relleno');
      relleno.style.width = total === 0 ? '0' : `${(presentes / total) * 100}%`;
      const barra = this.crear('span', '', 'medidor');
      barra.setAttribute('aria-hidden', 'true');
      barra.append(relleno);

      const contenido = this.crear('div', '', 'medidor-celda');
      contenido.append(barra, this.crear('span', porcentaje, 'medidor-valor'));
      const celda = document.createElement('td');
      celda.append(contenido);
      return celda;
    },

    /** Muestra el diálogo y resuelve true solo si se confirma (Esc equivale a cancelar). */
    confirmarEliminacion(registro) {
      const dialogo = this.elementos['dialogo-eliminar'];
      this.elementos['mensaje-dialogo'].textContent = `¿Eliminar el registro de ${registro.nombre} `
        + `(${registro.taller}, ${Utilidades.formatearFecha(registro.fecha)})? Esta acción no se puede deshacer.`;
      dialogo.returnValue = '';
      dialogo.showModal();
      return new Promise((resolver) => {
        dialogo.addEventListener('close', () => resolver(dialogo.returnValue === 'confirmar'), { once: true });
      });
    },

    notificar(mensaje, esError = false) {
      const caja = this.elementos.notificacion;
      caja.textContent = mensaje;
      caja.classList.toggle('error-notificacion', esError);
      caja.classList.add('visible');
      clearTimeout(this.temporizador);
      this.temporizador = setTimeout(() => caja.classList.remove('visible'), 3500);
    },

    mostrarAviso(mensaje) {
      const aviso = this.elementos['aviso-almacenamiento'];
      aviso.textContent = mensaje;
      aviso.hidden = !mensaje;
    },
  };

  /* ================= 7. Controlador ================= */

  const Controlador = {
    registros: [],
    idEditado: null,

    iniciar() {
      Vista.iniciar();
      this.recargar();
      Vista.reiniciarFormulario();
      this.enlazarEventos();
    },

    recargar() {
      const { registros, aviso } = Repositorio.cargar();
      this.registros = registros;
      Vista.mostrarAviso(aviso);
      this.actualizar();
    },

    actualizar() {
      const talleres = Servicio.talleres(this.registros);
      Vista.actualizarFiltroTalleres(talleres);

      const filtros = Vista.leerFiltros();
      const visibles = Servicio.filtrar(this.registros, filtros);

      Vista.renderizarListado(visibles, this.registros.length);
      Vista.renderizarReporte(
        Servicio.resumir(visibles),
        Servicio.reportePorTaller(visibles, filtros.taller ? [filtros.taller] : talleres),
        filtros,
      );
    },

    /** Guarda y solo si tiene éxito actualiza el estado en memoria. */
    persistir(registros) {
      if (!Repositorio.guardar(registros)) {
        Vista.notificar('No se pudo guardar. Revise el espacio o los permisos del navegador.', true);
        return false;
      }
      this.registros = registros;
      this.actualizar();
      return true;
    },

    guardarFormulario() {
      const datos = Utilidades.normalizar(Vista.leerFormulario());
      const errores = Validador.validar(datos, this.registros, this.idEditado);
      Vista.mostrarErrores(errores);
      if (Object.keys(errores).length > 0) return;

      const esEdicion = this.idEditado !== null;
      const registro = { id: esEdicion ? this.idEditado : Utilidades.generarId(), ...datos };
      const nuevos = esEdicion
        ? this.registros.map((r) => (r.id === registro.id ? registro : r))
        : [...this.registros, registro];

      if (!this.persistir(nuevos)) return;

      const visible = Servicio.filtrar([registro], Vista.leerFiltros()).length === 1;
      const mensaje = esEdicion ? 'Registro actualizado.' : 'Participante registrado.';
      Vista.notificar(visible ? mensaje : `${mensaje} Los filtros actuales lo ocultan.`);

      this.idEditado = null;
      // Tras un alta se conservan taller y fecha para registrar varios participantes seguidos.
      Vista.reiniciarFormulario(esEdicion ? {} : registro);
    },

    editar(id) {
      const registro = this.registros.find((r) => r.id === id);
      if (!registro) return;
      this.idEditado = id;
      Vista.cargarEnFormulario(registro);
    },

    cancelarEdicion() {
      this.idEditado = null;
      Vista.reiniciarFormulario();
    },

    async eliminar(id) {
      const registro = this.registros.find((r) => r.id === id);
      if (!registro || !(await Vista.confirmarEliminacion(registro))) return;

      if (!this.persistir(this.registros.filter((r) => r.id !== id))) return;
      if (this.idEditado === id) this.cancelarEdicion();
      Vista.notificar('Registro eliminado.');
    },

    enlazarEventos() {
      const { elementos } = Vista;
      const { formulario } = elementos;

      formulario.addEventListener('submit', (evento) => {
        evento.preventDefault();
        this.guardarFormulario();
      });

      // Mientras se corrige un campo marcado, el mensaje se actualiza al instante.
      formulario.addEventListener('input', ({ target }) => {
        if (target.getAttribute('aria-invalid') !== 'true') return;
        const datos = Utilidades.normalizar(Vista.leerFormulario());
        Vista.mostrarError(target.name, Validador.validarCampo(target.name, datos));
      });

      elementos['boton-cancelar'].addEventListener('click', () => this.cancelarEdicion());

      elementos['filtro-taller'].addEventListener('change', () => this.actualizar());
      elementos['filtro-fecha'].addEventListener('input', () => this.actualizar());
      elementos['boton-limpiar'].addEventListener('click', () => {
        Vista.limpiarFiltros();
        this.actualizar();
      });

      // Delegación: un solo manejador para todos los botones de la tabla.
      elementos['cuerpo-listado'].addEventListener('click', ({ target }) => {
        const boton = target.closest('button[data-accion]');
        if (!boton) return;
        const { accion, id } = boton.dataset;
        if (accion === 'editar') this.editar(id);
        if (accion === 'eliminar') this.eliminar(id);
      });

      // Sincroniza los datos cuando se modifican desde otra pestaña.
      window.addEventListener('storage', ({ key }) => {
        if (key !== null && key !== CONFIG.CLAVE_ALMACENAMIENTO) return;
        this.recargar();
        if (this.idEditado && !this.registros.some((r) => r.id === this.idEditado)) {
          this.cancelarEdicion();
          Vista.notificar('El registro en edición se eliminó desde otra pestaña.', true);
        }
      });
    },
  };

  Controlador.iniciar();
})();
