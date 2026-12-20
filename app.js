


import { supabase } from "./supabase.js";

let partidos = [];
let parejas = [];
let productos = [];
let categorias = [];
let enfrentamientos = [];
let configuracion = {};
let categoriaActual = "todos";
let temporizador;
let partidoVisible = null;
const formulariosAbiertos = new Set();

// SEGURIDAD DEL CONTENIDO

function seguro(valor) {
    return String(valor ?? "").replace(/[&<>"']/g, c => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    })[c]);
}

function imagenSegura(valor) {
    try {
        const url = new URL(valor);
        return url.protocol === "https:" ? url.href : "";
    } catch {
        return "";
    }
}

function dinero(valor) {
    return Number(valor || 0).toFixed(2);
}

function notificar(mensaje) {
    const aviso = document.getElementById("notificacion");

    aviso.textContent = mensaje;
    aviso.hidden = false;

    clearTimeout(temporizador);

    temporizador = setTimeout(() => {
        aviso.hidden = true;
    }, 4500);
}

// CARGAR BASE DE DATOS

async function cargarDatos() {
    try {
        const resultados = await Promise.all([
            supabase.from("partidos").select("*")
                .order("fecha").order("hora"),

            supabase.from("parejas").select("*")
                .order("creado_en"),

            supabase.from("productos").select("*")
                .eq("publicado", true)
                .order("destacado", { ascending: false }),

            supabase.from("categorias").select("*")
                .order("nombre"),

            supabase.from("enfrentamientos").select("*")
                .eq("publicado", true)
                .order("turno").order("cancha"),

            supabase.from("configuracion").select("*")
                .eq("id", 1).single()
        ]);

        for (const resultado of resultados) {
            if (resultado.error) throw resultado.error;
        }

        partidos = resultados[0].data || [];
        parejas = resultados[1].data || [];
        productos = resultados[2].data || [];
        categorias = resultados[3].data || [];
        enfrentamientos = resultados[4].data || [];
        configuracion = resultados[5].data || {};

        mostrarPartidos();
        mostrarEnfrentamientos();
        mostrarCategorias();
        mostrarProductos();
        mostrarEstadisticas();
        mostrarContacto();

    } catch (error) {
        console.error(error);

        for (const id of [
            "lista-partidos",
            "lista-productos",
            "lista-enfrentamientos"
        ]) {
            document.getElementById(id).innerHTML =
                '<div class="empty">No se pudieron cargar los datos. Intenta actualizar la página.</div>';
        }

        notificar("Error de conexión con Supabase.");
    }
}

// PARTIDOS

function categoriaMixta(categoria) {
    return /(^|[^\p{L}])mixt[oa]s?(?=$|[^\p{L}])/iu.test(String(categoria || ""));
}

function selectorGenero(nombre, etiqueta, deshabilitado = false) {
    return `<label>${etiqueta}
        <select name="${nombre}" ${deshabilitado ? "disabled" : "required"}>
            <option value="">Seleccionar</option>
            <option value="hombre">Hombre</option>
            <option value="mujer">Mujer</option>
        </select>
    </label>`;
}

function mostrarPartidos() {
    const contenedor = document.getElementById("lista-partidos");

    const disponibles = partidos.filter(
        p => p.estado !== "finalizado"
    );

    if (!disponibles.length) {
        contenedor.innerHTML = `
            <div class="empty">
                Todavía no hay quedadas disponibles.
                ¡Pronto tendremos nuevos encuentros!
            </div>
        `;
        return;
    }

    contenedor.innerHTML = disponibles.map(p => {

        const inscritos = parejas.filter(
            pareja => pareja.partido_id === p.id
        );

        const ocupados = inscritos.reduce(
            (total, pareja) =>
                total + (pareja.jugador2 ? 2 : 1),
            0
        );

        const libres = Math.max(0, p.cupos - ocupados);

        const porcentaje = Math.min(
            100, ocupados / p.cupos * 100
        );

        const abierto =
            p.estado === "abierto" && libres > 0;
        const mixto = categoriaMixta(p.categoria);

        const filaPareja = (par, i) => `
            <li class="pair-item">
                <span class="pair-num" aria-label="Pareja ${i + 1}">${i + 1}</span>
                <span class="pair-names">
                    ${seguro(par.jugador1)}
                    ${par.jugador2 ? `<span class="pair-divider"> / </span>${seguro(par.jugador2)}`
                        : '<span class="waiting-partner">Esperando pareja</span>'}
                </span>
            </li>
        `;

        return `
            <article class="match-card" data-carrusel-id="${seguro(p.id)}">

                <div class="match-heading">
                    <div class="match-heading-main">
                        <span class="badge">${seguro(p.categoria)}</span>
                        <h3>${seguro(p.titulo)}</h3>
                    </div>
                    <div class="price">$${dinero(p.precio)}<small>por jugador</small></div>
                </div>

                <div class="match-details">
                    <span>📅 ${seguro(p.fecha.split("-").reverse().join("/"))}</span>
                    <span>🕒 ${seguro(p.hora.slice(0,5))}</span>
                    <span>📍 ${seguro(p.lugar)}</span>
                    <span>🎾 ${seguro(p.canchas)} cancha(s)</span>
                </div>

                ${p.premio ? `<div class="match-prize">🏆 <strong>Premio:</strong> ${seguro(p.premio)}</div>` : ""}

                <div class="capacity">
                    <strong>${ocupados}/${p.cupos} inscritos</strong>
                    <span>${libres ? `${libres} cupos libres` : "Cupos completos"}</span>
                </div>

                <div class="progress-bar" role="progressbar" aria-label="Ocupación del partido"
                     aria-valuemin="0" aria-valuemax="${seguro(p.cupos)}" aria-valuenow="${Math.min(ocupados, Number(p.cupos))}">
                    <span style="width:${porcentaje}%"></span>
                </div>

                <div class="pairs-list">
                    <h4>Jugadores inscritos</h4>
                    ${inscritos.length ? `
                        <ul class="roster-list">
                            ${inscritos.slice(0, 2).map(filaPareja).join("")}
                        </ul>
                        ${inscritos.length > 2 ? `
                            <details class="roster-more">
                                <summary>Ver todos los inscritos (${ocupados})</summary>
                                <ul class="roster-list">
                                    ${inscritos.slice(2).map((par, i) => filaPareja(par, i + 2)).join("")}
                                </ul>
                            </details>
                        ` : ""}
                    ` : '<p class="match-muted">Aún no hay inscritos.</p>'}
                </div>

                ${abierto ? `
                    <details class="signup-panel" data-signup-id="${seguro(p.id)}"
                        ${formulariosAbiertos.has(p.id) ? "open" : ""}>
                        <summary class="btn signup-toggle">Inscribirme <span aria-hidden="true">↗</span></summary>
                        <form class="signup-form" data-partido="${seguro(p.id)}">
                        <select name="tipo">
                            <option value="individual">
                                Inscripción individual
                            </option>
                            ${libres >= 2 ? `
                                <option value="pareja">
                                    Inscripción en pareja
                                </option>
                            ` : ""}
                        </select>

                        <div class="signup-datos">
                            <label>Nombre
                                <input name="nombre1" placeholder="Tu nombre"
                                       autocomplete="given-name" maxlength="69" required>
                            </label>
                            <label>Apellido
                                <input name="apellido1" placeholder="Tu apellido"
                                       autocomplete="family-name" maxlength="69" required>
                            </label>
                        </div>

                        ${mixto ? selectorGenero("genero1", "Género del jugador") : ""}

                        <div class="signup-datos signup-pareja" hidden>
                            <label>Nombre del segundo jugador
                                <input name="nombre2" placeholder="Nombre de tu pareja"
                                       maxlength="69" disabled>
                            </label>
                            <label>Apellido del segundo jugador
                                <input name="apellido2" placeholder="Apellido de tu pareja"
                                       maxlength="69" disabled>
                            </label>
                            ${mixto ? selectorGenero("genero2", "Género del segundo jugador", true) : ""}
                        </div>

                        <label>Celular de contacto
                            <input name="telefono" type="tel" inputmode="tel"
                                   autocomplete="tel" placeholder="09XXXXXXXX o +593..."
                                   maxlength="30" required>
                        </label>

                        <button class="btn" type="submit">
                            Inscribirme →
                        </button>
                    </form>
                    </details>

                ` : `
                    <div class="match-closed">
                        ${libres === 0 ? "Cupos completos" : "Inscripciones cerradas"}
                    </div>
                `}

            </article>
        `;

    }).join("");

    activarCarruselPartidos(contenedor);

    contenedor.querySelectorAll(".signup-panel").forEach(panel => {
        panel.addEventListener("toggle", () => {
            const id = panel.dataset.signupId;
            if (panel.open) formulariosAbiertos.add(id);
            else formulariosAbiertos.delete(id);
        });
    });

    contenedor.querySelectorAll(".signup-form")
        .forEach(formulario => {

            const tipo = formulario.elements.tipo;
            const segundo = formulario.querySelector(".signup-pareja");

            function actualizarTipo() {
                const esPareja = tipo.value === "pareja";
                segundo.hidden = !esPareja;
                segundo.querySelectorAll("input, select").forEach(campo => {
                    campo.required = esPareja;
                    campo.disabled = !esPareja;
                });
            }
            tipo.addEventListener("change", actualizarTipo);
            actualizarTipo();

            formulario.addEventListener(
                "submit", inscribirJugadores
            );
        });
}

// CARRUSEL DE PARTIDOS (CELULARES)
function activarCarruselPartidos(contenedor) {
    const tarjetas = [...contenedor.querySelectorAll('.match-card')];
    if (tarjetas.length < 2) return;
    let actual = Math.max(0, tarjetas.findIndex(t => t.dataset.carruselId === partidoVisible));
    const controles = document.createElement('div');
    controles.className = 'partidos-controles';
    controles.innerHTML = `<button type="button" aria-label="Partido anterior">&#10094;</button><span aria-live="polite"></span><button type="button" aria-label="Partido siguiente">&#10095;</button>`;
    contenedor.prepend(controles);
    const [anterior, siguiente] = controles.querySelectorAll('button');
    const contador = controles.querySelector('span');
    function mostrar(indice) {
        actual = (indice + tarjetas.length) % tarjetas.length;
        partidoVisible = tarjetas[actual].dataset.carruselId;
        tarjetas.forEach((t, i) => t.classList.toggle('partido-oculto-movil', i !== actual));
        contador.textContent = `Partido ${actual + 1} de ${tarjetas.length}`;
    }
    anterior.addEventListener('click', () => mostrar(actual - 1));
    siguiente.addEventListener('click', () => mostrar(actual + 1));
    tarjetas.forEach(t => {
        let inicio = null;
        t.addEventListener('touchstart', e => {
            inicio = e.touches.length === 1 && !e.target.closest('input, select, button, textarea, a, summary, label')
                ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null;
        }, { passive: true });
        t.addEventListener('touchcancel', () => { inicio = null; }, { passive: true });
        t.addEventListener('touchend', e => {
            if (!inicio || !window.matchMedia('(max-width: 650px)').matches) return;
            const dx = e.changedTouches[0].clientX - inicio.x;
            const dy = e.changedTouches[0].clientY - inicio.y;
            inicio = null;
            if (Math.abs(dx) > 65 && Math.abs(dx) > Math.abs(dy) * 1.5) mostrar(actual + (dx < 0 ? 1 : -1));
        }, { passive: true });
    });
    mostrar(actual);
}

// INSCRIPCIONES

async function inscribirJugadores(evento) {
    evento.preventDefault();

    const formulario = evento.currentTarget;
    const boton = formulario.querySelector("button");
    if (boton.disabled) return;

    const esPareja = formulario.elements.tipo.value === "pareja";
    const limpiar = valor => valor.trim().replace(/\s+/g, " ");
    const nombre1 = limpiar(formulario.elements.nombre1.value);
    const apellido1 = limpiar(formulario.elements.apellido1.value);
    const nombre2 = esPareja ? limpiar(formulario.elements.nombre2.value) : null;
    const apellido2 = esPareja ? limpiar(formulario.elements.apellido2.value) : null;
    const mixto = Boolean(formulario.elements.genero1);
    const genero1 = mixto ? formulario.elements.genero1.value : null;
    const genero2 = mixto && esPareja ? formulario.elements.genero2.value : null;
    const campos = esPareja
        ? [nombre1, apellido1, nombre2, apellido2]
        : [nombre1, apellido1];

    if (campos.some(campo => !/\p{L}/u.test(campo))) {
        notificar("Escribe el nombre y apellido de cada jugador.");
        return;
    }
    if ((nombre1 + " " + apellido1).length > 70 ||
        (esPareja && (nombre2 + " " + apellido2).length > 70)) {
        notificar("Cada nombre completo puede tener hasta 70 caracteres.");
        return;
    }

    if (mixto) {
        const generosValidos = ["hombre", "mujer"];
        if (!generosValidos.includes(genero1) ||
            (esPareja && !generosValidos.includes(genero2))) {
            notificar("Selecciona Hombre o Mujer para cada jugador.");
            return;
        }
        if (esPareja && genero1 === genero2) {
            notificar("En un mixto la pareja debe ser un hombre y una mujer.");
            return;
        }
    }

    let telefono = formulario.elements.telefono.value.replace(/[\s().-]/g, "");
    if (/^09[0-9]{8}$/.test(telefono)) {
        telefono = "+593" + telefono.slice(1);
    } else if (/^5939[0-9]{8}$/.test(telefono)) {
        telefono = "+" + telefono;
    }
    if (!/^\+[1-9][0-9]{7,14}$/.test(telefono)) {
        notificar("Ingresa un celular válido: 09XXXXXXXX o código internacional con +.");
        return;
    }

    boton.disabled = true;
    boton.textContent = "Inscribiendo...";

    try {
        const { data, error } = await supabase.rpc(
            "inscribir_jugadores_mixto",
            {
                p_partido_id: formulario.dataset.partido,
                p_nombre1: nombre1,
                p_apellido1: apellido1,
                p_telefono: telefono,
                p_nombre2: nombre2,
                p_apellido2: apellido2,
                p_genero1: genero1,
                p_genero2: genero2
            }
        );

        if (error) throw error;

        formulariosAbiertos.delete(formulario.dataset.partido);
        await cargarDatos();

        notificar(data || "Inscripción exitosa.");

    } catch (error) {
        notificar(error.message || "Error de inscripción.");

    } finally {
        boton.disabled = false;
        boton.textContent = "Inscribirme →";
    }
}

// ENFRENTAMIENTOS

function nombrePareja(id) {
    const pareja = parejas.find(p => p.id === id);

    if (!pareja) return "Por definir";

    return pareja.jugador1 + " / " +
        (pareja.jugador2 || "Por definir");
}

function ganador(e) {
    if (e.puntos1 == null || e.puntos2 == null) return null;
    const a = Number(e.puntos1), b = Number(e.puntos2);
    return a > b ? e.pareja1_id : b > a ? e.pareja2_id :
        Number(e.punto_oro) === 1 ? e.pareja1_id : Number(e.punto_oro) === 2 ? e.pareja2_id : null;
}
function marcador(e) {
    if (e.puntos1 == null || e.puntos2 == null) return 'Pendiente';
    return `${seguro(e.puntos1)} - ${seguro(e.puntos2)}`;
}
function estadoJuego(e) {
    const g = ganador(e);
    if (!g) return e.puntos1 != null && e.puntos2 != null ? 'Desempate pendiente' : 'Pendiente';
    return `${Number(e.puntos1) === Number(e.puntos2) ? 'Punto de oro: ' : 'Ganadores: '}${seguro(nombrePareja(g))}`;
}
function clasificacionPublica(juegos) {
    const grupos = new Map();
    for (const e of juegos.filter(e => e.fase !== 'final')) {
        const grupo = e.grupo || 'General';
        if (!grupos.has(grupo)) grupos.set(grupo, new Map());
        const tabla = grupos.get(grupo);
        for (const id of [e.pareja1_id,e.pareja2_id]) if (!tabla.has(id)) tabla.set(id,{id,pj:0,pg:0,jf:0,jc:0});
        const g = ganador(e);
        if (!g) continue;
        const a=tabla.get(e.pareja1_id), b=tabla.get(e.pareja2_id);
        a.pj++; b.pj++; a.jf+=Number(e.puntos1); a.jc+=Number(e.puntos2);
        b.jf+=Number(e.puntos2); b.jc+=Number(e.puntos1); tabla.get(g).pg++;
    }
    return [...grupos].map(([grupo,tabla]) => {
        const base=(a,b)=>b.pg-a.pg || (b.jf-b.jc)-(a.jf-a.jc) || b.jf-a.jf;
        const filas=[...tabla.values()].sort(base);
        const bloques=[];
        for(const f of filas){const ultimo=bloques[bloques.length-1]; if(ultimo && base(ultimo[0],f)===0) ultimo.push(f); else bloques.push([f]);}
        let pos=1;
        const html=bloques.map(bl=>{
            if(bl.length===2){const directos=juegos.filter(e=>e.fase!=='final' && (e.grupo||'General')===grupo && [e.pareja1_id,e.pareja2_id].includes(bl[0].id) && [e.pareja1_id,e.pareja2_id].includes(bl[1].id)); const wins=bl.map(f=>directos.filter(e=>ganador(e)===f.id).length); if(wins[0]!==wins[1]){if(wins[1]>wins[0]) bl.reverse(); return bl.map(f=>fila(f,pos++)).join('');}}
            const inicio=pos; pos+=bl.length; return bl.map(f=>fila(f,inicio)).join('');
        }).join('');
        function fila(f,n){return `<tr><td>${n}</td><td style="overflow-wrap:anywhere">${seguro(nombrePareja(f.id))}</td><td>${f.pj}</td><td>${f.pg}</td><td>${f.jf}</td><td>${f.jc}</td><td>${f.jf-f.jc}</td></tr>`;}
        return `<section style="margin:18px 0"><h4>Clasificación · ${seguro(grupo)}</h4><div style="overflow-x:auto"><table style="display:table;width:100%;font-size:12px"><thead><tr><th>Pos.</th><th>Pareja</th><th>PJ</th><th>PG</th><th>JF</th><th>JC</th><th>Dif.</th></tr></thead><tbody>${html}</tbody></table></div><small>PJ: jugados · PG: ganados · JF: juegos a favor · JC: juegos en contra. Posiciones iguales indican empate sin resolver.</small></section>`;
    }).join('');
}
function mostrarEnfrentamientos() {
    const contenedor = document.getElementById("lista-enfrentamientos");
    const publicados = partidos.filter(p =>
        enfrentamientos.some(e => e.partido_id === p.id)
    );

    if (!publicados.length) {
        contenedor.innerHTML = '<div class="empty">Todavía no hay enfrentamientos publicados.</div>';
        return;
    }

    const equipo = id => `<div class="fixture-team"><strong>${seguro(nombrePareja(id))}</strong></div>`;
    const tarjetaJuego = e => `
        <div class="fixture-game">
            <div class="fixture-game-top">
                <span class="fixture-turn">Turno ${seguro(e.turno)}</span>
                <span class="fixture-court">Cancha ${seguro(e.cancha)}</span>
            </div>
            <div class="fixture-group">Grupo ${seguro(e.grupo || "General")}</div>
            <div class="fixture-versus">
                ${equipo(e.pareja1_id)}
                <strong class="fixture-score">${e.puntos1 == null || e.puntos2 == null ? "VS" : marcador(e)}</strong>
                ${equipo(e.pareja2_id)}
            </div>
            <div class="fixture-status ${ganador(e) ? "fixture-done" : ""}">${estadoJuego(e)}</div>
        </div>`;

    contenedor.innerHTML = publicados.map(p => {
        const juegos = enfrentamientos.filter(e => e.partido_id === p.id);
        const grupos = juegos.filter(e => e.fase !== "final");
        const final = juegos.find(e => e.fase === "final");
        const g = final && ganador(final);

        return `<article class="fixture-card">
            <div class="fixture-heading">
                <h3>${seguro(p.titulo)}</h3>
                ${p.estado === "finalizado" ? '<span class="badge">Quedada finalizada</span>' : ""}
            </div>
            ${grupos.length ? `
                <div class="fixture-games">
                    ${grupos.map(tarjetaJuego).join("")}
                </div>
                <details class="classification-panel">
                    <summary>Ver clasificación de grupos</summary>
                    ${clasificacionPublica(grupos)}
                </details>
            ` : ""}
            ${final ? `
                <section class="fixture-final">
                    <div class="final-heading">
                        <h3>🏆 Gran final</h3>
                        <span>Cancha ${seguro(final.cancha)}</span>
                    </div>
                    <div class="fixture-versus">
                        ${equipo(final.pareja1_id)}
                        <strong class="fixture-score">${final.puntos1 == null || final.puntos2 == null ? "VS" : marcador(final)}</strong>
                        ${equipo(final.pareja2_id)}
                    </div>
                    <div class="fixture-status ${g ? "fixture-done" : ""}">${estadoJuego(final)}</div>
                    ${g ? `
                        <div class="champions">
                            <span>Campeones de la quedada</span>
                            <strong>${seguro(nombrePareja(g))}</strong>
                            <p>Subcampeones: ${seguro(nombrePareja(g === final.pareja1_id ? final.pareja2_id : final.pareja1_id))}</p>
                        </div>
                    ` : ""}
                </section>
            ` : ""}
        </article>`;
    }).join("");
}

// CATEGORIAS

function mostrarCategorias() {
    const contenedor =
        document.getElementById("filtros-categorias");

    contenedor.innerHTML = `
        <button class="filter"
                data-categoria="todos">
            Todos
        </button>

        ${categorias.map(c => `
            <button class="filter"
                    data-categoria="${seguro(c.id)}">
                ${seguro(c.nombre)}
            </button>
        `).join("")}
    `;

    contenedor.querySelectorAll("button")
        .forEach(boton => {

            boton.classList.toggle(
                "active",
                boton.dataset.categoria === categoriaActual
            );

            boton.addEventListener("click", () => {

                categoriaActual = boton.dataset.categoria;

                mostrarCategorias();
                mostrarProductos();
            });
        });
}

// WHATSAPP

function numeroWhatsapp() {
    const numero = String(
        configuracion.whatsapp || ""
    ).replace(/\D/g, "");

    return /^[1-9]\d{7,14}$/.test(numero)
        ? numero : "";
}

function enlaceWhatsapp(producto) {
    const numero = numeroWhatsapp();

    if (!numero) return "";

    const mensaje =
        `Hola, Padel Point. Estoy interesado en ` +
        `${producto.nombre} de $${dinero(producto.precio)}. ` +
        `¿Me pueden dar más información?`;

    return `https://wa.me/${numero}?text=${encodeURIComponent(mensaje)}`;
}

// TIENDA

function mostrarProductos() {
    const contenedor =
        document.getElementById("lista-productos");

    const filtrados = productos.filter(p =>
        categoriaActual === "todos" ||
        p.categoria_id === categoriaActual
    );

    if (!filtrados.length) {
        contenedor.innerHTML = `
            <div class="empty">
                Próximamente tendremos nuevos productos.
            </div>
        `;
        return;
    }

    contenedor.innerHTML = filtrados.map(p => {

        const categoria = categorias.find(
            c => c.id === p.categoria_id
        );

        const enlace = enlaceWhatsapp(p);
        const imagen = imagenSegura(p.imagen);
        const comprar = p.disponible && enlace;

        return `
            <article class="product-card">

                ${comprar ? `
                    <a href="${seguro(enlace)}"
                       target="_blank"
                       rel="noopener noreferrer">
                ` : ""}

                ${imagen ? `
                    <img src="${seguro(imagen)}"
                         alt="${seguro(p.nombre)}"
                         loading="lazy">
                ` : `
                    <div style="padding:55px 15px;text-align:center;font-size:55px">
                        🎾
                    </div>
                `}

                <div class="product-info">

                    <span class="badge">
                        ${seguro(categoria?.nombre || "Pádel")}
                    </span>

                    <h3>${seguro(p.nombre)}</h3>

                    <p>${seguro(p.descripcion || "")}</p>

                    <div class="price">
                        $${dinero(p.precio)}
                    </div>

                    ${comprar ? `
                        <span class="whatsapp-btn">
                            Comprar por WhatsApp
                        </span>
                    ` : `
                        <button class="btn" disabled>
                            ${p.disponible ?
                                "Contacto no configurado" :
                                "Agotado"}
                        </button>
                    `}

                </div>

                ${comprar ? "</a>" : ""}

            </article>
        `;

    }).join("");
}

// ESTADISTICAS

function mostrarEstadisticas() {
    document.getElementById("total-partidos")
        .textContent = partidos.length;

    document.getElementById("total-jugadores")
        .textContent = parejas.reduce(
            (total, p) =>
                total + (p.jugador2 ? 2 : 1),
            0
        );

    document.getElementById("total-enfrentamientos")
        .textContent = enfrentamientos.length;
}

// CONTACTO

function mostrarContacto() {
    const contenedor =
        document.getElementById("contacto-club");

    const numero = numeroWhatsapp();

    contenedor.innerHTML = `
        ${numero ? `
            <p>
                <a href="https://wa.me/${numero}"
                   target="_blank"
                   rel="noopener noreferrer">
                    WhatsApp
                </a>
            </p>
        ` : ""}

        ${configuracion.direccion ? `
            <p>${seguro(configuracion.direccion)}</p>
        ` : ""}
    `;
}

// INICIAR PAGINA

cargarDatos();






