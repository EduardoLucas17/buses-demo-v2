/** @odoo-module **/

import { patch } from "@web/core/utils/patch";
import { rpc } from "@web/core/network/rpc";
import { busDashboard } from "@dev_bus_booking_management_system/static/src/js/bus_dashboard";
import {
    paintDashboardSeatGrid,
    paintDashboardTemplateMalla,
    setActiveDashboardMallaFloor,
} from "./bus_dashboard_paint";

function rapitechEnsureFloorBar(component, response, opts = {}) {
    const mode = opts.mode === "malla" ? "malla" : "legacy";
    const bar =
        document.getElementById("bus_dashboard_floor_tabs") ||
        document.getElementById("rapitech_floor_bar");
    if (!bar) return;
    let floors;
    if (mode === "malla" && response.malla && response.malla.floors) {
        floors = response.malla.floors.map((fl) => ({ floor: fl.floorKey }));
    } else {
        floors = response.floors || [];
    }
    bar.innerHTML = floors
        .map((fl) => {
            const n = Number(fl.floor);
            let lbl = `Piso ${n}`;
            if (n === 1) lbl = "1.er piso";
            else if (n === 2) lbl = "2.º piso";
            return `<button type="button" class="btn btn-sm bus-dash-floor-tab" data-floor="${n}" role="tab">${lbl}</button>`;
        })
        .join("");
    bar.classList.remove("d-none");
    bar.classList.add("d-flex");
    bar.querySelectorAll(".bus-dash-floor-tab").forEach((btn) => {
        btn.addEventListener("click", async (e) => {
            const f = parseInt(e.currentTarget.getAttribute("data-floor"), 10);
            component._rapitechActiveFloor = f;
            bar.querySelectorAll(".bus-dash-floor-tab").forEach((b) => {
                const bf = parseInt(b.getAttribute("data-floor"), 10);
                b.classList.toggle("bus-dash-floor-tab--active", bf === f);
            });
            if (mode === "malla") {
                setActiveDashboardMallaFloor(f);
                return;
            }
            const payload = (component._rapitechLayoutResponse?.floors || []).find(
                (x) => Number(x.floor) === f
            );
            if (payload) {
                await paintDashboardSeatGrid(
                    component,
                    payload.total_row,
                    payload.row_layout,
                    payload.seats || []
                );
            }
        });
    });
}

function rapitechHideFloorBar() {
    const bar = document.getElementById("bus_dashboard_floor_tabs") || document.getElementById("rapitech_floor_bar");
    if (bar) {
        bar.innerHTML = "";
        bar.classList.add("d-none");
        bar.classList.remove("d-flex");
    }
}

patch(busDashboard.prototype, {
    async prepareBusLayout() {
        const busTypeEl = document.querySelector("#bus_type_selection");
        const journeyDateEl = document.querySelector("#journey_date");
        const startPointEl = document.querySelector("#bus_start_point_selection");
        const endPointEl = document.querySelector("#bus_end_point_selection");

        if (!busTypeEl || !journeyDateEl || !startPointEl || !endPointEl) {
            return;
        }

        const bus_type_selection = busTypeEl.value;
        const journey_date_selection = journeyDateEl.value;
        const start_point_selection = startPointEl.value;
        const end_point_selection = endPointEl.value;
        const route_id = this.state.main_route_id;

        const response = await rpc("/bus/layout", {
            data: {
                bus_type: bus_type_selection,
                route_id: route_id || 0,
                journey_date: journey_date_selection,
                start_point: start_point_selection,
                end_point: end_point_selection,
            },
        });

        this.state.booked_seat_ids = response.booked_seat_ids;
        this.state.route_price = response.route_price;
        this.state.service_class_type = response.service_class;
        this.state.dept_time = response.dept_time;

        const combinedRouteElement = document.getElementById("start_to_end");
        if (combinedRouteElement && response.start_point && response.end_point) {
            combinedRouteElement.style.display = "block";
            combinedRouteElement.textContent = `${response.start_point} - ${response.end_point}`;
        } else if (combinedRouteElement) {
            combinedRouteElement.style.display = "none";
        }

        const journey_date = document.getElementById("journey_date_id");
        const total_fare = document.getElementById("total_fare_id");
        const service_class = document.getElementById("service_class_id");
        const bus_ref_no = document.getElementById("bus_reference_id");
        const route_dept_time = document.getElementById("dept_time_id");

        this.state.ticket_no = "REF" + Math.floor(100000 + Math.random() * 900000);

        const dateObj = new Date(journey_date_selection);
        const day = String(dateObj.getDate()).padStart(2, "0");
        const month = String(dateObj.getMonth() + 1).padStart(2, "0");
        const year = dateObj.getFullYear();
        const formattedDate = `${day}-${month}-${year}`;

        if (journey_date_selection && journey_date) {
            journey_date.style.display = "block";
            journey_date.textContent = `${formattedDate}`;
        } else if (journey_date) {
            journey_date.style.display = "none";
        }

        if (bus_ref_no) {
            bus_ref_no.style.display = "block";
            bus_ref_no.textContent = `${this.state.ticket_no}`;
        }

        if (route_dept_time) {
            route_dept_time.style.display = "block";
            route_dept_time.textContent = `${this.state.dept_time}`;
        }

        if (total_fare) {
            total_fare.style.display = "block";
            total_fare.textContent = `${this.state.route_price}`;
        }

        if (service_class) {
            service_class.style.display = "block";
            service_class.textContent = `${this.state.service_class_type}`;
        }

        const malla = response.malla;
        const useMalla =
            malla &&
            malla.has_template &&
            Array.isArray(malla.floors) &&
            malla.floors.length > 0;

        if (useMalla) {
            const mfloors = malla.floors;
            /* Varios pisos: mismo criterio que OWL — bloques apilados y scroll; sin depender de pestañas. */
            rapitechHideFloorBar();
            this._rapitechLayoutResponse = response;
            this._rapitechLastRouteId = route_id;
            await paintDashboardTemplateMalla(this, mfloors, Number(mfloors[0].floorKey));
            return;
        }

        const multiFloor = response.floors && response.floors.length >= 2;
        if (multiFloor) {
            if (this._rapitechLastRouteId !== route_id) {
                this._rapitechActiveFloor = Number(response.floors[0].floor) || 1;
            }
            this._rapitechLastRouteId = route_id;
            this._rapitechLayoutResponse = response;
            rapitechEnsureFloorBar(this, response);

            const bar =
                document.getElementById("bus_dashboard_floor_tabs") ||
                document.getElementById("rapitech_floor_bar");
            if (bar) {
                const want = this._rapitechActiveFloor || Number(response.floors[0].floor) || 1;
                bar.querySelectorAll(".bus-dash-floor-tab").forEach((b) => {
                    const bf = parseInt(b.getAttribute("data-floor"), 10);
                    b.classList.toggle("bus-dash-floor-tab--active", bf === want);
                });
            }

            const payload = response.floors.find(
                (x) =>
                    Number(x.floor) ===
                    (this._rapitechActiveFloor || Number(response.floors[0].floor) || 1)
            );
            if (payload) {
                await paintDashboardSeatGrid(
                    this,
                    payload.total_row,
                    payload.row_layout,
                    payload.seats || []
                );
            }
            return;
        }

        rapitechHideFloorBar();
        this._rapitechLayoutResponse = null;

        const totalRow = response.total_row || 10;
        const layout = response.row_layout || "2-2";
        const seats = response.seats || [];
        await paintDashboardSeatGrid(this, totalRow, layout, seats);
    },

    async createSeatCheckbox(seat, isLeft) {
        const root = await this._super(seat, isLeft);
        const cb = root.querySelector('input[type="checkbox"]');
        if (cb && !cb.disabled) {
            const selected = this.state.selectedSeatIds.map(String).includes(String(seat.seat_id));
            if (selected) {
                cb.checked = true;
                const inner = root.querySelector(".o_m_cell_inner");
                if (inner) {
                    inner.classList.add("bus-dash-seat-selected");
                }
            }
        }
        return root;
    },
});
