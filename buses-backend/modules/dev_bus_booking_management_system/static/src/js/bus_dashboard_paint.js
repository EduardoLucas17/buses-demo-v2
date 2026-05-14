/** @odoo-module **/
/**
 * Dibuja el mapa del dashboard con el mismo esquema visual que la plantilla OWL (malla).
 */

const AISLE_SVG = `
<svg class="o_m_icon_svg" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path d="M12 4v16M8 8l4-4 4 4M8 16l4 4 4-4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
</svg>`;

const WINDSHIELD_SVG = `
<svg class="o_bus_windshield_svg" viewBox="0 0 300 30" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <rect x="2" y="3" width="296" height="24" rx="10" fill="#F3F4F5" stroke="#E5E7EB"/>
    <rect x="10" y="7" width="128" height="14" rx="5" fill="#EEEEEE"/>
    <rect x="162" y="7" width="128" height="14" rx="5" fill="#EEEEEE"/>
    <rect x="144" y="5" width="12" height="20" rx="3" fill="#E5E7EB"/>
</svg>`;

const BUS_DASH_SEAT_SVG = `
<svg class="o_m_seat_svg" viewBox="0 0 28 30" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
<rect x="4" y="2" width="20" height="15" rx="4" fill="currentColor" opacity=".92"/>
<rect x="4" y="18" width="20" height="6" rx="3" fill="currentColor" opacity=".72"/>
<rect x="5" y="24.5" width="4.5" height="3.5" rx="1.5" fill="currentColor" opacity=".5"/>
<rect x="18.5" y="24.5" width="4.5" height="3.5" rx="1.5" fill="currentColor" opacity=".5"/>
<rect x="1.5" y="12" width="3" height="9" rx="1.5" fill="currentColor" opacity=".45"/>
<rect x="23.5" y="12" width="3" height="9" rx="1.5" fill="currentColor" opacity=".45"/>
</svg>`;

export function createAisleCell() {
    const td = document.createElement("td");
    td.className = "o_m_cell";
    td.innerHTML = `<div class="o_m_cell_inner o_m_type_aisle">${AISLE_SVG}</div>`;
    return td;
}

export function showLegacySeatGrid(show) {
    const leg = document.getElementById("bus_dashboard_legacy_cabin");
    const tplMount = document.getElementById("bus_dashboard_template_mount");
    if (leg) leg.style.display = show ? "" : "none";
    if (tplMount) {
        tplMount.style.display = show ? "none" : "";
        if (show) tplMount.innerHTML = "";
    }
}

/**
 * Rejilla clásica por filas (`row_layout`) dentro de un tbody cualquiera (p. ej. malla por piso).
 *
 * @param {object} component — busDashboard (createSeatCheckbox)
 * @param {HTMLTableSectionElement} tbody
 * @param {number} totalRow
 * @param {string} layoutStr — ej. "2-2"
 * @param {object[]} seats
 */
export async function paintSeatRowsLegacyIntoTbody(component, tbody, totalRow, layoutStr, seats) {
    let layout = layoutStr || "2-2";
    let [leftCount, rightCount] = layout.split("-").map(Number);
    if (!Number.isFinite(leftCount)) leftCount = 2;
    if (!Number.isFinite(rightCount)) rightCount = 2;

    tbody.innerHTML = "";

    const rows = Math.max(1, Number(totalRow) || 10);
    let seatIndex = 0;
    let isLeft = true;
    const list = seats || [];
    for (let row = 1; row <= rows; row++) {
        const tr = document.createElement("tr");

        for (let i = 0; i < leftCount; i++) {
            const td = document.createElement("td");
            td.className = "o_m_cell";
            if (seatIndex < list.length) {
                td.appendChild(await component.createSeatCheckbox(list[seatIndex++], isLeft));
            }
            tr.appendChild(td);
        }

        tr.appendChild(createAisleCell());

        for (let i = 0; i < rightCount; i++) {
            const td = document.createElement("td");
            td.className = "o_m_cell";
            if (seatIndex < list.length) {
                td.appendChild(await component.createSeatCheckbox(list[seatIndex++], !isLeft));
            }
            tr.appendChild(td);
        }

        tbody.appendChild(tr);
        isLeft = !isLeft;
    }
}

/**
 * @param {object} component — instancia busDashboard (createSeatCheckbox)
 * @param {number} totalRow
 * @param {string} layoutStr — ej. "2-2"
 * @param {object[]} seats
 */
export async function paintDashboardSeatGrid(component, totalRow, layoutStr, seats) {
    showLegacySeatGrid(true);

    const tbody = document.querySelector("#busSeatlayout tbody");
    const thead = document.querySelector("#busSeatlayout thead");
    const table = document.getElementById("busSeatlayout");

    if (!tbody || !table) return;

    if (!component.state.route_line_list || Object.keys(component.state.route_line_list).length === 0) {
        table.style.display = "none";
        return;
    }
    table.style.display = "table";
    if (thead) {
        thead.innerHTML = "";
    }

    table.classList.add("o_bus_malla_table");

    await paintSeatRowsLegacyIntoTbody(component, tbody, totalRow, layoutStr, seats);
}

function createWindshieldWrap() {
    const w = document.createElement("div");
    w.className = "o_bus_windshield";
    w.innerHTML = WINDSHIELD_SVG;
    return w;
}

/**
 * @param {object} it — celda como en OWL BusSeatmapMallaField (`tableRows.cells`)
 */
async function buildDashboardMallaTd(component, it) {
    const td = document.createElement("td");
    td.className = it.isHole ? "o_m_cell o_m_cell--hole" : "o_m_cell o_m_cell--clickable";
    td.dataset.floor = String(it.f);
    td.dataset.row = String(it.r);
    td.dataset.col = String(it.c);
    if (it.data && it.data.id) td.dataset.cellid = String(it.data.id);

    if (it.isHole) {
        td.innerHTML = `<div class="o_m_cell_inner o_m_type_hole"></div>`;
        return td;
    }

    if (it.stairContinuation) {
        td.innerHTML = `<div class="o_m_cell_inner o_m_type_stairs o_m_stair_continuation">
            <svg class="o_m_icon_svg" viewBox="0 0 24 24" fill="none">
                <path d="M3 21h5v-5h5v-5h5V6" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
            </svg>
        </div>`;
        return td;
    }

    if (it.isSeat) {
        const ds = it.data && it.data.dashboard_seat;
        if (ds) {
            td.appendChild(await component.createSeatCheckbox(ds, true));
            return td;
        }
        const inner = document.createElement("div");
        inner.className = "o_m_cell_inner o_m_type_seat bus-dash-seat-unlinked";
        inner.innerHTML = BUS_DASH_SEAT_SVG;
        const numer = document.createElement("span");
        numer.className = "o_m_numer";
        numer.textContent = it.seatNum || "—";
        inner.appendChild(numer);
        td.appendChild(inner);
        return td;
    }

    if (it.cellType === "aisle") {
        td.innerHTML = `<div class="o_m_cell_inner o_m_type_aisle">${AISLE_SVG}</div>`;
        return td;
    }
    if (it.cellType === "television") {
        td.innerHTML = `<div class="o_m_cell_inner ${it.typeClass}">
            <svg class="o_m_icon_svg" viewBox="0 0 24 24" fill="none">
                <rect x="2" y="3" width="20" height="14" rx="2.5" fill="currentColor" opacity=".9"/>
                <path d="M8 20h8M12 17v3" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
            </svg>
            <span class="o_m_lbl">TV</span>
        </div>`;
        return td;
    }
    if (it.cellType === "bathroom") {
        td.innerHTML = `<div class="o_m_cell_inner ${it.typeClass}">
            <svg class="o_m_icon_svg" viewBox="0 0 24 24" fill="none">
                <ellipse cx="12" cy="8.5" rx="4" ry="4.5" fill="currentColor" opacity=".9"/>
                <path d="M5 19c0-3.5 3.1-6 7-6s7 2.5 7 6" fill="currentColor" opacity=".55"/>
            </svg>
            <span class="o_m_lbl">WC</span>
        </div>`;
        return td;
    }
    if (it.cellType === "stairs") {
        td.innerHTML = `<div class="o_m_cell_inner ${it.typeClass}">
            <svg class="o_m_icon_svg" viewBox="0 0 24 24" fill="none">
                <path d="M3 21h5v-5h5v-5h5V6" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
            </svg>
        </div>`;
        return td;
    }
    if (it.cellType === "blocked") {
        td.innerHTML = `<div class="o_m_cell_inner ${it.typeClass}">
            <svg class="o_m_icon_svg" viewBox="0 0 24 24" fill="none">
                <circle cx="12" cy="12" r="9" stroke="currentColor" stroke-width="2"/>
                <line x1="5.6" y1="5.6" x2="18.4" y2="18.4" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
            </svg>
        </div>`;
        return td;
    }
    td.innerHTML = `<div class="o_m_cell_inner ${it.typeClass || "o_m_type_empty"}"></div>`;
    return td;
}

/**
 * Pinta la misma rejilla que el editor de malla (geometría por plantilla).
 * @param {object} component — busDashboard
 * @param {Array<{floorKey:number, floorTitle:string, tableRows:object[]}>} floors
 * @param {number} activeFloor — reservado (pestañas); la malla apila todos los pisos como en OWL.
 */
export async function paintDashboardTemplateMalla(component, floors, activeFloor) {
    showLegacySeatGrid(false);
    const mount = document.getElementById("bus_dashboard_template_mount");
    const tableLegacy = document.getElementById("busSeatlayout");
    if (tableLegacy) tableLegacy.style.display = "none";
    if (!mount) return;

    if (!component.state.route_line_list || Object.keys(component.state.route_line_list).length === 0) {
        mount.innerHTML = "";
        mount.style.display = "none";
        return;
    }

    mount.innerHTML = "";
    mount.style.display = "block";

    for (const fl of floors || []) {
        const fn = Number(fl.floorKey);
        const section = document.createElement("div");
        section.className = "bus-dashboard-malla-floor-section";
        section.dataset.floor = String(fn);
        /* Igual que el widget OWL de malla: todos los pisos visibles con scroll (sin ocultar el 2.º). */
        section.style.display = "block";

        const header = document.createElement("div");
        header.className = "o_malla_floor_header";
        const pill = document.createElement("span");
        pill.className = "o_malla_floor_pill";
        pill.textContent = fl.floorTitle || `Piso ${fn}`;
        header.appendChild(pill);
        section.appendChild(header);

        const cabinWrap = document.createElement("div");
        cabinWrap.className = "o_bus_cabin_wrap";
        cabinWrap.appendChild(createWindshieldWrap());

        const inner = document.createElement("div");
        inner.className = "o_bus_cabin_inner";
        const table = document.createElement("table");
        /* No usar o_malla_readonly_table: en malla.css pone pointer-events:none y anula el click de compra. */
        table.className = "o_bus_malla_table o_bus_dashboard_malla_table";

        const tbody = document.createElement("tbody");
        const tplRows = Array.isArray(fl.tableRows) ? fl.tableRows : [];
        const hasTemplateRows = tplRows.length > 0;
        const leg = fl.legacy;
        const hasLegacy =
            leg &&
            Array.isArray(leg.seats) &&
            leg.seats.length > 0 &&
            Number(leg.total_row) > 0;

        if (hasTemplateRows) {
            for (const rrow of tplRows) {
                const tr = document.createElement("tr");
                for (const cell of rrow.cells || []) {
                    tr.appendChild(await buildDashboardMallaTd(component, cell));
                }
                tbody.appendChild(tr);
            }
        } else if (hasLegacy) {
            await paintSeatRowsLegacyIntoTbody(
                component,
                tbody,
                leg.total_row,
                leg.row_layout || "2-2",
                leg.seats
            );
        }

        table.appendChild(tbody);
        inner.appendChild(table);
        cabinWrap.appendChild(inner);

        const rear = document.createElement("div");
        rear.className = "o_bus_rear";
        cabinWrap.appendChild(rear);

        section.appendChild(cabinWrap);
        mount.appendChild(section);
    }
}

export function setActiveDashboardMallaFloor(floorNum) {
    const want = Number(floorNum);
    document.querySelectorAll(".bus-dashboard-malla-floor-section").forEach((el) => {
        const fn = Number(el.getAttribute("data-floor"));
        el.style.display = fn === want ? "block" : "none";
    });
}
