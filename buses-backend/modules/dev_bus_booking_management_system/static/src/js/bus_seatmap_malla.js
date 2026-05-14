/** @odoo-module */
import { registry } from "@web/core/registry";
import { _t } from "@web/core/l10n/translation";
import { Dialog } from "@web/core/dialog/dialog";
import { debounce } from "@web/core/utils/timing";
import { charField, CharField } from "@web/views/fields/char/char_field";
import { Component, onWillStart, onWillUpdateProps, useState, xml } from "@odoo/owl";
import { useService } from "@web/core/utils/hooks";
import { useRecordObserver } from "@web/model/relational_model/utils";

/* ─── Paleta ─────────────────────────────────────────────────── */
const PALETTE = [
    { type: "none",       label: "Ninguno"  },
    { type: "seat",       label: "Asiento"  },
    { type: "aisle",      label: "Pasillo"  },
    { type: "television", label: "TV"       },
    { type: "bathroom",   label: "WC"       },
    { type: "stairs",     label: "Escalera" },
    { type: "empty",      label: "Vacío"    },
    { type: "blocked",    label: "Bloq."    },
    { type: "quitar",     label: "Vaciar"   },
];

/* ─── Clases por tipo ────────────────────────────────────────── */
const TYPE_CLASS = {
    seat:       "o_m_type_seat",
    aisle:      "o_m_type_aisle",
    bathroom:   "o_m_type_bath",
    stairs:     "o_m_type_stairs",
    television: "o_m_type_television",
    empty:      "o_m_type_empty",
    blocked:    "o_m_type_blocked",
    hole:       "o_m_type_hole",
};

/* ─── Componente ─────────────────────────────────────────────── */
class BusSeatmapMallaField extends CharField {
    static template = xml`
        <div class="o_bus_malla_hero w-100">

            <t t-if="mallaState.loading">
                <div class="d-flex align-items-center justify-content-center gap-2 text-muted py-5">
                    <div class="spinner-border spinner-border-sm" role="status"/>
                    <span>Cargando malla…</span>
                </div>
            </t>

            <t t-elif="!resId">
                <div class="text-center text-muted small py-4">Guarde el registro para cargar la malla.</div>
            </t>

            <t t-elif="mallaState.error">
                <div class="alert alert-danger small mb-0" t-esc="mallaState.error"/>
            </t>

            <t t-else="">

                <!-- ── Paleta (solo borrador / editable) ── -->
                <div class="o_malla_palette" t-if="mallaState.floorsOut.length &amp;&amp; !isMallaReadonly">
                    <t t-foreach="palette" t-as="p" t-key="p.type">
                        <button type="button"
                            t-attf-class="o_malla_chip o_malla_chip--{{p.type}} {{mallaState.pick === p.type ? 'active' : ''}}"
                            t-att-draggable="p.type === 'none' ? 'false' : 'true'"
                            t-att-data-type="p.type"
                            t-on-dragstart="onDragStartChip"
                            t-on-click="onPaletteClick"
                        >
                            <t t-if="p.type === 'none'">
                                <svg class="o_chip_svg" viewBox="0 0 20 20" fill="none">
                                    <path d="M4 6l5 5-5 5M11 4l5 5-5 5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" opacity=".55"/>
                                </svg>
                            </t>
                            <t t-elif="p.type === 'seat'">
                                <svg class="o_chip_svg" viewBox="0 0 20 20" fill="none">
                                    <rect x="3" y="2" width="14" height="11" rx="2.5" fill="currentColor" opacity=".9"/>
                                    <rect x="3" y="14" width="4" height="4" rx="1.2" fill="currentColor"/>
                                    <rect x="13" y="14" width="4" height="4" rx="1.2" fill="currentColor"/>
                                    <rect x="1.5" y="8" width="2.5" height="7" rx="1.2" fill="currentColor" opacity=".6"/>
                                    <rect x="16" y="8" width="2.5" height="7" rx="1.2" fill="currentColor" opacity=".6"/>
                                </svg>
                            </t>
                            <t t-elif="p.type === 'aisle'">
                                <svg class="o_chip_svg" viewBox="0 0 20 20" fill="none">
                                    <path d="M10 3v14M6 7l4-4 4 4M6 13l4 4 4-4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
                                </svg>
                            </t>
                            <t t-elif="p.type === 'television'">
                                <svg class="o_chip_svg" viewBox="0 0 20 20" fill="none">
                                    <rect x="2" y="3" width="16" height="11" rx="2" fill="currentColor" opacity=".9"/>
                                    <path d="M7 17h6M10 14v3" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>
                                </svg>
                            </t>
                            <t t-elif="p.type === 'bathroom'">
                                <svg class="o_chip_svg" viewBox="0 0 20 20" fill="none">
                                    <ellipse cx="10" cy="7.5" rx="3.5" ry="4" fill="currentColor" opacity=".9"/>
                                    <path d="M4 15c0-3.3 2.7-5.5 6-5.5s6 2.2 6 5.5" fill="currentColor" opacity=".55"/>
                                </svg>
                            </t>
                            <t t-elif="p.type === 'stairs'">
                                <svg class="o_chip_svg" viewBox="0 0 20 20" fill="none">
                                    <path d="M3 17h4v-4h4v-4h4V5" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
                                </svg>
                            </t>
                            <t t-elif="p.type === 'empty'">
                                <svg class="o_chip_svg" viewBox="0 0 20 20" fill="none">
                                    <rect x="3" y="3" width="14" height="14" rx="2.5" stroke="currentColor" stroke-width="1.8" stroke-dasharray="3 2"/>
                                </svg>
                            </t>
                            <t t-elif="p.type === 'blocked'">
                                <svg class="o_chip_svg" viewBox="0 0 20 20" fill="none">
                                    <circle cx="10" cy="10" r="7" stroke="currentColor" stroke-width="1.8"/>
                                    <line x1="4.9" y1="4.9" x2="15.1" y2="15.1" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>
                                </svg>
                            </t>
                            <t t-elif="p.type === 'quitar'">
                                <svg class="o_chip_svg" viewBox="0 0 20 20" fill="none">
                                    <path d="M5 5l10 10M15 5L5 15" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
                                </svg>
                            </t>
                            <span t-esc="p.label"/>
                        </button>
                    </t>
                </div>

                <!-- ── Hint ── -->
                <div t-if="mallaState.pick &amp;&amp; mallaState.pick !== 'none' &amp;&amp; !isMallaReadonly" class="o_malla_edit_hint">
                    &#9998; Pintando <strong t-esc="mallaState.pick"/>. Haz clic en celdas para colocar; cambia el chip o pulsa «Ninguno» para parar.
                    <button type="button" class="o_malla_cancel_btn" t-on-click="cancelPick">&#10005; Detener</button>
                </div>

                <!-- ── Pisos ── -->
                <t t-foreach="mallaState.floorsOut" t-as="fl" t-key="fl.floorKey">
                    <div class="o_malla_floor_header">
                        <span class="o_malla_floor_pill" t-esc="fl.floorTitle"/>
                    </div>

                    <div class="o_bus_cabin_wrap">
                        <div class="o_bus_windshield">
                            <svg class="o_bus_windshield_svg" viewBox="0 0 300 30" fill="none" xmlns="http://www.w3.org/2000/svg" style="width:100%;display:block;height:28px;">
                                <rect x="2" y="3" width="296" height="24" rx="10" fill="#F3F4F5" stroke="#E5E7EB"/>
                                <rect x="10" y="7" width="128" height="14" rx="5" fill="#EEEEEE"/>
                                <rect x="162" y="7" width="128" height="14" rx="5" fill="#EEEEEE"/>
                                <rect x="144" y="5" width="12" height="20" rx="3" fill="#E5E7EB"/>
                            </svg>
                        </div>

                        <div class="o_bus_cabin_inner">
                            <table t-attf-class="o_bus_malla_table {{ (!isMallaReadonly &amp;&amp; mallaState.pick &amp;&amp; mallaState.pick !== 'none') ? 'o_malla_pick_active' : '' }} {{ isMallaReadonly &amp;&amp; !interactiveRouteFareClicks ? 'o_malla_readonly_table' : '' }} {{ interactiveRouteFareClicks ? 'o_m_route_fare_editable' : '' }}">
                                <tbody>
                                    <t t-foreach="fl.tableRows" t-as="rrow" t-key="rrow.key">
                                        <tr>
                                            <t t-foreach="rrow.cells" t-as="it" t-key="it.wkey">
                                                <td
                                                    t-attf-class="o_m_cell {{it.isHole ? 'o_m_cell--hole' : 'o_m_cell--clickable'}}"
                                                    t-att-data-floor="it.f"
                                                    t-att-data-row="it.r"
                                                    t-att-data-col="it.c"
                                                    t-att-data-cellid="it.data and it.data.id or ''"
                                                    t-on-click="onCellClick"
                                                    t-on-drop="onDrop"
                                                    t-on-dragover="onDragOver"
                                                >
                                                    <!-- HUECO -->
                                                    <t t-if="it.isHole">
                                                        <div class="o_m_cell_inner o_m_type_hole"/>
                                                    </t>

                                                    <!-- 2x2 lindero escalera (mismo look; solo TV puede romper) -->
                                                    <t t-elif="it.stairContinuation">
                                                        <div class="o_m_cell_inner o_m_type_stairs o_m_stair_continuation">
                                                            <svg class="o_m_icon_svg" viewBox="0 0 24 24" fill="none">
                                                                <path d="M3 21h5v-5h5v-5h5V6" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
                                                            </svg>
                                                        </div>
                                                    </t>

                                                    <!-- ASIENTO -->
                                                    <t t-elif="it.isSeat">
                                                        <div t-attf-class="o_m_cell_inner {{it.typeClass}}">
                                                            <svg class="o_m_seat_svg" viewBox="0 0 28 30" fill="none">
                                                                <rect x="4" y="2" width="20" height="15" rx="4" fill="currentColor" opacity=".92"/>
                                                                <rect x="4" y="18" width="20" height="6" rx="3" fill="currentColor" opacity=".72"/>
                                                                <rect x="5" y="24.5" width="4.5" height="3.5" rx="1.5" fill="currentColor" opacity=".5"/>
                                                                <rect x="18.5" y="24.5" width="4.5" height="3.5" rx="1.5" fill="currentColor" opacity=".5"/>
                                                                <rect x="1.5" y="12" width="3" height="9" rx="1.5" fill="currentColor" opacity=".45"/>
                                                                <rect x="23.5" y="12" width="3" height="9" rx="1.5" fill="currentColor" opacity=".45"/>
                                                            </svg>
                                                            <span t-if="it.seatNum" class="o_m_numer" t-esc="it.seatNum"/>
                                                            <span t-if="it.fareLabel" class="o_m_fare_lbl" t-esc="it.fareLabel"/>
                                                        </div>
                                                    </t>

                                                    <!-- PASILLO -->
                                                    <t t-elif="it.cellType === 'aisle'">
                                                        <div t-attf-class="o_m_cell_inner {{it.typeClass}}">
                                                            <svg class="o_m_icon_svg" viewBox="0 0 24 24" fill="none">
                                                                <path d="M12 4v16M8 8l4-4 4 4M8 16l4 4 4-4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
                                                            </svg>
                                                        </div>
                                                    </t>

                                                    <!-- TV -->
                                                    <t t-elif="it.cellType === 'television'">
                                                        <div t-attf-class="o_m_cell_inner {{it.typeClass}}">
                                                            <svg class="o_m_icon_svg" viewBox="0 0 24 24" fill="none">
                                                                <rect x="2" y="3" width="20" height="14" rx="2.5" fill="currentColor" opacity=".9"/>
                                                                <path d="M8 20h8M12 17v3" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
                                                            </svg>
                                                            <span class="o_m_lbl">TV</span>
                                                        </div>
                                                    </t>

                                                    <!-- WC -->
                                                    <t t-elif="it.cellType === 'bathroom'">
                                                        <div t-attf-class="o_m_cell_inner {{it.typeClass}}">
                                                            <svg class="o_m_icon_svg" viewBox="0 0 24 24" fill="none">
                                                                <ellipse cx="12" cy="8.5" rx="4" ry="4.5" fill="currentColor" opacity=".9"/>
                                                                <path d="M5 19c0-3.5 3.1-6 7-6s7 2.5 7 6" fill="currentColor" opacity=".55"/>
                                                            </svg>
                                                            <span class="o_m_lbl">WC</span>
                                                        </div>
                                                    </t>

                                                    <!-- ESCALERA -->
                                                    <t t-elif="it.cellType === 'stairs'">
                                                        <div t-attf-class="o_m_cell_inner {{it.typeClass}}">
                                                            <svg class="o_m_icon_svg" viewBox="0 0 24 24" fill="none">
                                                                <path d="M3 21h5v-5h5v-5h5V6" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
                                                            </svg>
                                                        </div>
                                                    </t>

                                                    <!-- BLOQUEADO -->
                                                    <t t-elif="it.cellType === 'blocked'">
                                                        <div t-attf-class="o_m_cell_inner {{it.typeClass}}">
                                                            <svg class="o_m_icon_svg" viewBox="0 0 24 24" fill="none">
                                                                <circle cx="12" cy="12" r="9" stroke="currentColor" stroke-width="2"/>
                                                                <line x1="5.6" y1="5.6" x2="18.4" y2="18.4" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
                                                            </svg>
                                                        </div>
                                                    </t>

                                                    <!-- VACÍO / fallback -->
                                                    <t t-else="">
                                                        <div t-attf-class="o_m_cell_inner {{it.typeClass}}"/>
                                                    </t>

                                                </td>
                                            </t>
                                        </tr>
                                    </t>
                                </tbody>
                            </table>
                        </div>

                        <div class="o_bus_rear"/>
                    </div>
                </t>
            </t>
        </div>
    `;
    static props = { ...CharField.props };

    setup() {
        super.setup();
        this.orm = useService("orm");
        this.notification = useService("notification");
        this.palette = PALETTE;
        this._cellMap = {};
        this.mallaState = useState({
            loading: true,
            error: null,
            pick: "none",
            floorsOut: [],
        });
        onWillStart(() => this.loadMalla());
        onWillUpdateProps((next) => {
            if (next.readonly) {
                this.mallaState.pick = "none";
            }
            const a = this._resIdOf(next);
            if (a && a !== this._resIdOf(this.props)) this.loadMalla();
        });
    }

    get resId() { return this._resIdOf(this.props); }

    /** Plantilla publicada / formulario solo lectura */
    get isMallaReadonly() {
        return Boolean(this.props.readonly);
    }

    /** Ruta tarifas: permite clics en asientos aunque la malla sea “solo lectura” para edición de geometría. */
    get interactiveRouteFareClicks() {
        return false;
    }

    _resIdOf(props) {
        const r = props && props.record;
        if (!r) return null;
        return r.resId || (r.data && r.data.id) || (r.model && r.model.root && r.model.root.resId);
    }

    _cellKey(f, r, c) { return `${f}:${r}:${c}`; }

    onDragStartChip(ev) {
        if (this.props.readonly) return;
        const el = ev.target && ev.target.closest && ev.target.closest("[data-type]");
        const cellType = el && el.dataset && el.dataset.type;
        if (!cellType || cellType === "none") {
            ev.preventDefault();
            return;
        }
        ev.dataTransfer.setData("text/celltype", cellType);
        try { ev.dataTransfer.setData("text/plain", cellType); } catch (_) {}
    }

    onPaletteClick(ev) {
        if (this.props.readonly) return;
        const el = ev.target && ev.target.closest && ev.target.closest("[data-type]");
        const cellType = el && el.dataset && el.dataset.type;
        if (!cellType) return;
        this.mallaState.pick = cellType;
    }

    cancelPick() { this.mallaState.pick = "none"; }

    onDragOver(ev) { ev.preventDefault(); }

    onCellClick(ev) {
        if (this.props.readonly) return;
        if (!this.mallaState.pick || this.mallaState.pick === "none") return;
        const { floor, row, col, cellid } = ev.currentTarget.dataset;
        const data = this._cellMap[this._cellKey(+floor, +row, +col)] || (cellid ? { id: +cellid } : null);
        this.applyType(this.mallaState.pick, +floor, +row, +col, data);
    }

    async onDrop(ev) {
        if (this.props.readonly) return;
        ev.preventDefault();
        const dragType = (ev.dataTransfer.getData("text/celltype") || ev.dataTransfer.getData("text/plain") || "").trim();
        const stickyType = this.mallaState.pick && this.mallaState.pick !== "none" ? this.mallaState.pick : "";
        const type = dragType || stickyType;
        if (!type) return;
        const { floor, row, col, cellid } = ev.currentTarget.dataset;
        const data = this._cellMap[this._cellKey(+floor, +row, +col)] || (cellid ? { id: +cellid } : null);
        await this.applyType(type, +floor, +row, +col, data);
    }

    async loadMalla() {
        const id = this.resId;
        if (!id) { this.mallaState.loading = false; this.mallaState.floorsOut = []; return; }
        this.mallaState.loading = true;
        this.mallaState.error = null;
        try {
            const p = await this.orm.call("bus.seatmap.template", "malla_load_data", [id], {
                context: this.props.record && this.props.record.context,
            });
            this._cellMap = {};
            const byF = {};
            for (const c of p.cells) {
                if (!byF[c.floor]) byF[c.floor] = [];
                byF[c.floor].push(c);
                this._cellMap[this._cellKey(c.floor, c.row, c.col)] = c;
            }
            const order = Object.keys(byF).map((x) => parseInt(x, 10)).sort((a, b) => a - b);
            this.mallaState.floorsOut = order.map((f) => this._buildTable(byF[f], f));
        } catch (e) {
            this.mallaState.floorsOut = [];
            this._cellMap = {};
            this.mallaState.error =
                (e && e.data && (e.data.name || (e.data.message && String(e.data.message)))) ||
                (e && e.message) || String(e);
        } finally {
            this.mallaState.loading = false;
        }
    }

    _buildTable(list, floor) {
        if (!list || !list.length) return { floorKey: floor, floorTitle: `Piso ${floor}`, tableRows: [] };
        let maxR = 0, maxC = 0;
        for (const c of list) {
            if (c.row > maxR) maxR = c.row;
            if (c.col > maxC) maxC = c.col;
        }
        const grid = Array.from({ length: maxR + 1 }, () => Array(maxC + 1).fill(null));
        for (const c of list) grid[c.row][c.col] = c;

        const tableRows = grid.map((row, r) => ({
            key: `r-${floor}-${r}`,
            cells: row.map((data, c) => {
                if (!data) {
                    return { f: floor, r, c, data: null, wkey: `h${floor}${r}${c}`, isHole: true };
                }
                const t = data.type;
                const stairContinuation = Boolean(
                    data.stair_continuation ?? data.stairContinuation
                );
                const isSeat = t === "seat" && !stairContinuation;
                const seatNum = isSeat ? String(data.label != null ? data.label : "").trim() : "";
                return {
                    f: floor, r, c, data,
                    wkey: `c${floor}${r}${c}`,
                    isHole: false,
                    stairContinuation,
                    isSeat,
                    seatNum,
                    cellType: t,
                    typeClass: TYPE_CLASS[t] || "o_m_type_seat",
                };
            }),
        }));
        return { floorKey: floor, floorTitle: `Piso ${floor}`, tableRows };
    }

    async applyType(cellType, f, r, c, cell) {
        if (this.props.readonly) return;
        if (cellType === "quitar" || cellType === "delete") {
            const ctx = this.props.record && this.props.record.context;
            const emptyVals = {
                cell_type: "empty",
                is_window_side: false,
                is_aisle_side: false,
            };
            const snap = this._snapshotScroll();
            try {
                if (cell && cell.id) {
                    await this.orm.write(
                        "bus.seatmap.template.cell",
                        [cell.id],
                        emptyVals,
                        { context: ctx }
                    );
                    this.notification.add(_t("Celda vaciada (sigue editable)"), { type: "info" });
                } else {
                    await this.orm.create(
                        "bus.seatmap.template.cell",
                        [
                            {
                                template_id: this.resId,
                                floor: f,
                                row_index: r,
                                column_index: c,
                                ...emptyVals,
                            },
                        ],
                        { context: ctx }
                    );
                    this.notification.add(_t("Celda vacía creada en esa posición"), { type: "info" });
                }
            } catch (e) {
                this._notifyErr(e);
            }
            await this.loadMalla();
            await this._softReload();
            this._restoreScroll(snap);
            return;
        }
        if (cellType === "stairs" && f !== 2) {
            this.notification.add("La escalera solo puede colocarse en piso 2.", { type: "warning" });
            return;
        }
        const vals = { cell_type: cellType, is_window_side: false, is_aisle_side: false };
        const ctx = this.props.record && this.props.record.context;
        const snap = this._snapshotScroll();
        try {
            if (cell && cell.id) {
                await this.orm.write("bus.seatmap.template.cell", [cell.id], vals, { context: ctx });
            } else {
                await this.orm.create("bus.seatmap.template.cell", [{
                    template_id: this.resId, floor: f,
                    row_index: r, column_index: c,
                    cell_type: cellType, is_window_side: false, is_aisle_side: false,
                }], { context: ctx });
            }
            this.notification.add(_t("Celda actualizada"), { type: "success" });
            await this.loadMalla();
            await this._softReload();
            this._restoreScroll(snap);
        } catch (e) { this._notifyErr(e); }
    }

    _notifyErr(e) {
        const d = e && e.data;
        let msg =
            (d && d.message && String(d.message)) || (d && d.name && String(d.name)) ||
            (e && e.message && String(e.message)) || String(e);
        if (d && d.arguments && d.arguments.length) msg += " " + d.arguments.map((a) => String(a)).join(" ");
        this.notification.add(msg, { type: "danger" });
    }

    _softReload() {
        // Deprecated path: full record reload causes form re-render and scroll reset.
        // Kept as no-op for subclass compatibility.
    }

    _scrollSelectors() {
        return [".o_content", ".o_form_view", ".o_action_manager", ".o_form_sheet_bg", ".o_form_sheet"];
    }

    _snapshotScroll() {
        const snap = { items: [], winY: window.scrollY, winX: window.scrollX };
        for (const sel of this._scrollSelectors()) {
            for (const el of document.querySelectorAll(sel)) {
                if (el.scrollTop > 0 || el.scrollLeft > 0) {
                    snap.items.push({ sel, top: el.scrollTop, left: el.scrollLeft });
                }
            }
        }
        return snap;
    }

    _restoreScroll(snap) {
        if (!snap) return;
        const apply = () => {
            const grouped = {};
            snap.items.forEach((it) => {
                (grouped[it.sel] = grouped[it.sel] || []).push(it);
            });
            for (const sel in grouped) {
                const nodes = document.querySelectorAll(sel);
                grouped[sel].forEach((it, i) => {
                    const el = nodes[i];
                    if (el) {
                        el.scrollTop = it.top;
                        el.scrollLeft = it.left;
                    }
                });
            }
            window.scrollTo(snap.winX, snap.winY);
        };
        requestAnimationFrame(() => {
            apply();
            requestAnimationFrame(() => {
                apply();
                setTimeout(apply, 0);
                setTimeout(apply, 50);
            });
        });
    }
}

const busMalla = {
    ...charField,
    component: BusSeatmapMallaField,
    displayName: _t("Malla (arrastre)"),
};
if (charField.supportedOptions) busMalla.supportedOptions = charField.supportedOptions;

registry.category("fields").add("bus_seatmap_malla", busMalla);

/** Modal para editar precio final de un asiento en la malla de tramo (Dialog estándar Odoo). */
class RouteSeatFareDialog extends Component {
    static components = { Dialog };
    static props = {
        close: Function,
        title: String,
        defaultAmount: { type: String, optional: true },
        finish: Function,
    };

    setup() {
        this.notification = useService("notification");
        this.state = useState({
            amount: this.props.defaultAmount || "",
        });
        if (this.env.dialogData) {
            /** Escape/X: solo resolver; `dialog.dismiss()` ya llama a `data.close()` después. */
            this.env.dialogData.dismiss = async () => {
                this.props.finish(null);
            };
        }
    }

    onInput(ev) {
        this.state.amount = ev.target.value;
    }

    onCancel() {
        this.props.finish(null);
        this.props.close();
    }

    onConfirm() {
        const trimmed = String(this.state.amount ?? "").trim();
        if (trimmed === "") {
            this.notification.add(_t("Indique un importe."), { type: "warning" });
            return;
        }
        const amount = parseFloat(trimmed.replace(",", "."));
        if (Number.isNaN(amount) || amount < 0) {
            this.notification.add(_t("Importe no válido (use números ≥ 0)."), { type: "warning" });
            return;
        }
        this.props.finish(amount);
        this.props.close();
    }

    static template = xml`
        <Dialog
            title="props.title"
            size="'md'"
            technical="false"
            contentClass="'o_route_seat_fare_dialog_modal'"
        >
            <div class="o_route_seat_fare_dialog_body">
                <label class="form-label fw-semibold text-900 mb-2" for="o_route_seat_fare_input">
                    Precio final en este tramo
                </label>
                <input
                    id="o_route_seat_fare_input"
                    type="number"
                    step="0.01"
                    min="0"
                    class="form-control form-control-lg"
                    placeholder="0.00"
                    t-att-value="state.amount"
                    t-on-input="onInput"
                    t-on-keydown="onKeydown"
                />
                <p class="text-muted small mt-3 mb-0">
                    Sustituye la tarifa base del piso para este asiento. Pulse Guardar o Ctrl+Enter.
                </p>
            </div>
            <t t-set-slot="footer">
                <button type="button" class="btn btn-secondary" t-on-click="onCancel">
                    Cancelar
                </button>
                <button type="button" class="btn btn-primary" t-on-click="onConfirm">
                    Guardar
                </button>
            </t>
        </Dialog>
    `;

    onKeydown(ev) {
        if (ev.key === "Enter" && (ev.ctrlKey || ev.metaKey)) {
            ev.preventDefault();
            this.onConfirm();
        }
    }
}

/** Misma malla OWL que la plantilla, solo lectura, datos desde `route.line.malla_tariffs_load_data`. */
class BusRouteTariffMallaField extends BusSeatmapMallaField {
    get isMallaReadonly() {
        return true;
    }

    get interactiveRouteFareClicks() {
        return !this.props.readonly;
    }

    setup() {
        super.setup();
        this.dialog = useService("dialog");
        this._debouncedReloadMalla = debounce(() => {
            this.loadMalla();
        }, 280);
        let lastFareSnap = "";
        useRecordObserver((record) => {
            const id = record.resId || (record.data && record.data.id);
            if (!id || id !== this.resId) {
                lastFareSnap = "";
                return;
            }
            const snap = this._routeLineFareSnapshot(record);
            if (lastFareSnap !== "" && snap !== lastFareSnap) {
                this._debouncedReloadMalla();
            }
            lastFareSnap = snap;
        });
    }

    /**
     * Firma que cambia si precios base o excepciones por asiento cambian (vista en vivo).
     */
    _routeLineFareSnapshot(record) {
        const d = record && record.data;
        if (!d) {
            return "";
        }
        let fareLines = "";
        const rel = d.route_seat_fare_line_ids;
        if (rel && rel.records && rel.records.length) {
            fareLines = rel.records
                .map((r) => {
                    const rid = r.resId === false ? `new:${r.id}` : r.resId;
                    const amt =
                        r.data && Object.prototype.hasOwnProperty.call(r.data, "amount")
                            ? r.data.amount
                            : "";
                    return `${rid}:${amt}`;
                })
                .sort()
                .join("|");
        } else if (rel && Array.isArray(rel.resIds)) {
            fareLines = JSON.stringify(rel.resIds);
        }
        return [
            d.price_first_floor,
            d.price_second_floor,
            fareLines,
        ].join("§");
    }

    async loadMalla() {
        const id = this.resId;
        if (!id) {
            this.mallaState.loading = false;
            this.mallaState.floorsOut = [];
            return;
        }
        this.mallaState.loading = true;
        this.mallaState.error = null;
        try {
            const p = await this.orm.call("route.line", "malla_tariffs_load_data", [id], {
                context: this.props.record && this.props.record.context,
            });
            this._cellMap = {};
            const byF = {};
            for (const c of p.cells) {
                if (!byF[c.floor]) byF[c.floor] = [];
                byF[c.floor].push(c);
                this._cellMap[this._cellKey(c.floor, c.row, c.col)] = c;
            }
            const order = Object.keys(byF).map((x) => parseInt(x, 10)).sort((a, b) => a - b);
            this.mallaState.floorsOut = order.map((f) => this._buildTableWithFares(byF[f], f));
        } catch (e) {
            this.mallaState.floorsOut = [];
            this._cellMap = {};
            this.mallaState.error =
                (e && e.data && (e.data.name || (e.data.message && String(e.data.message)))) ||
                (e && e.message) ||
                String(e);
        } finally {
            this.mallaState.loading = false;
        }
    }

    _buildTableWithFares(list, floor) {
        const out = super._buildTable(list, floor);
        for (const rrow of out.tableRows) {
            for (const it of rrow.cells) {
                if (it.data && it.data.fare_label != null) {
                    it.fareLabel = String(it.data.fare_label);
                }
            }
        }
        return out;
    }

    /**
     * Clic en celda: si es asiento y el formulario es editable, pedir precio final y guardar en route.seat.fare.
     */
    async onCellClick(ev) {
        if (!this.interactiveRouteFareClicks) {
            return super.onCellClick(ev);
        }
        ev.preventDefault();
        ev.stopPropagation();
        const { floor, row, col, cellid } = ev.currentTarget.dataset;
        const key = this._cellKey(+floor, +row, +col);
        const data =
            this._cellMap[key] ||
            (cellid ? { id: parseInt(cellid, 10) } : null);
        if (!data || data.type !== "seat" || data.stair_continuation || data.stairContinuation) {
            return;
        }
        const templateCellId = data.id;
        if (!templateCellId) {
            return;
        }
        const defaultVal = (data.fare_label != null && String(data.fare_label).trim() !== "")
            ? String(data.fare_label).replace(",", ".").trim()
            : "";
        const amount = await new Promise((resolve) => {
            let settled = false;
            const finish = (v) => {
                if (settled) {
                    return;
                }
                settled = true;
                resolve(v);
            };
            this.dialog.add(RouteSeatFareDialog, {
                title: _t("Tarifa por asiento"),
                defaultAmount: defaultVal,
                finish,
            });
        });
        if (amount === null || amount === undefined) {
            return;
        }
        const snap = this._snapshotScroll();
        try {
            await this.orm.call(
                "route.line",
                "set_seat_fare_for_template_cell",
                [[this.resId]],
                {
                    template_cell_id: templateCellId,
                    amount,
                    context: this.props.record && this.props.record.context,
                }
            );
            this.notification.add(_t("Precio del asiento actualizado."), { type: "success" });
            await this.loadMalla();
            await this._softReload();
            this._restoreScroll(snap);
        } catch (e) {
            this._notifyErr(e);
        }
    }

    onDrop(ev) {
        if (this.interactiveRouteFareClicks) {
            ev.preventDefault();
            return;
        }
        return super.onDrop(ev);
    }
}

const busRouteTariffMalla = {
    ...charField,
    component: BusRouteTariffMallaField,
    displayName: _t("Malla de asientos y tarifas"),
};
if (charField.supportedOptions) busRouteTariffMalla.supportedOptions = charField.supportedOptions;

registry.category("fields").add("bus_route_tariff_malla", busRouteTariffMalla);