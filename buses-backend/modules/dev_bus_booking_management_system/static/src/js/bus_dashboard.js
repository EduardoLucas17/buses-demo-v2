/** @odoo-module */
import { registry } from '@web/core/registry';
const { Component, onWillStart, onMounted, useState, useRef } = owl
import { useService } from "@web/core/utils/hooks";
import { rpc } from "@web/core/network/rpc";
import { loadJS } from "@web/core/assets";
import { _t } from "@web/core/l10n/translation";
import {
    paintDashboardSeatGrid,
    paintDashboardTemplateMalla,
    showLegacySeatGrid,
} from "./bus_dashboard_paint";

/** SVG idéntico al de la plantilla OWL (malla). */
const BUS_DASH_SEAT_SVG = `
<svg class="o_m_seat_svg" viewBox="0 0 28 30" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
<rect x="4" y="2" width="20" height="15" rx="4" fill="currentColor" opacity=".92"/>
<rect x="4" y="18" width="20" height="6" rx="3" fill="currentColor" opacity=".72"/>
<rect x="5" y="24.5" width="4.5" height="3.5" rx="1.5" fill="currentColor" opacity=".5"/>
<rect x="18.5" y="24.5" width="4.5" height="3.5" rx="1.5" fill="currentColor" opacity=".5"/>
<rect x="1.5" y="12" width="3" height="9" rx="1.5" fill="currentColor" opacity=".45"/>
<rect x="23.5" y="12" width="3" height="9" rx="1.5" fill="currentColor" opacity=".45"/>
</svg>`;

export class busDashboard extends Component {
    setup() {
        this.action = useService("action");
        this.orm = useService("orm");
        this.rpc = this.env.services.rpc
        this.state = useState({
            user_name: " ",
            user_img: " ",
            selectedSeats: [],
            selectedSeatIds: [],
            booked_seat_ids: [],
            route_id: 0,
            main_route_id: 0,
            route_line_list: [],
            route_price: 0.0,
            service_class_type: " ",
            dept_time: " ",
            ticket_no: 0,
        })
        onMounted(this.onMounted);
        onWillStart(this.onWillStart)
    }

    async onWillStart() {
        this.getUserData();
        await this.getGreetings()
        await this.prepareBusLayout()
        await loadJS("https://cdnjs.cloudflare.com/ajax/libs/html2pdf.js/0.10.1/html2pdf.bundle.min.js")
    }


    downloadReport(e) {
        e.stopPropagation();
        e.preventDefault();

        var opt = {
            margin: 1,
            filename: 'BusBookingDashboard.pdf',
            image: { type: 'jpeg', quality: 0.98 },
            html2canvas: { scale: 2 },
            jsPDF: { unit: 'px', format: [1920, 1080], orientation: 'landscape' }
        };
        html2pdf().set(opt).from(document.getElementById("dashboard")).save()

    }


    async onMounted() {
        this.getUserData();
        await this.prepareBusLayout()
        this.render_filter();
        await this.render_route_list()
    }

    async getGreetings() {
        var self = this;
        const now = new Date();
        const hours = now.getHours();
        if (hours >= 5 && hours < 12) {
            self.greetings = "Good Morning";
        }
        else if (hours >= 12 && hours < 18) {
            self.greetings = "Good Afternoon";
        }
        else {
            self.greetings = "Good Evening";
        }
    }


    render_filter() {
        rpc('/bus/all_filter').then(function (data) {
            var bus_types = data[0];
            var start_points = data[1]
            var end_points = data[2]

            bus_types?.forEach(bus_type => {
                const option = document.createElement('option');
                option.value = bus_type?.id;
                option.textContent = bus_type?.name;
                document.querySelector('#bus_type_selection')?.appendChild(option);
            });

            start_points?.forEach(start_point => {
                const option = document.createElement('option');
                option.value = start_point?.id;
                option.textContent = start_point?.name;
                document.querySelector('#bus_start_point_selection')?.appendChild(option);
            });

            end_points?.forEach(end_point => {
                const option = document.createElement('option');
                option.value = end_point?.id;
                option.textContent = end_point?.name;
                document.querySelector('#bus_end_point_selection')?.appendChild(option);
            });
        })

    }

    _onchangeBusFilter(ev) {
        this.render_route_list();
        this.prepareBusLayout();
    }

    async render_route_list(ev) {
        var bus_type_selection = document.querySelector('#bus_type_selection').value;
        var start_point_selection = document.querySelector('#bus_start_point_selection').value;
        var end_point_selection = document.querySelector('#bus_end_point_selection').value;
        var journey_date = document.querySelector('#journey_date').value;

        var self = this;

        await rpc("/bus_route/line/list/data", {
            'data': {
                'bus_type': bus_type_selection,
                'start_point': start_point_selection,
                'end_point': end_point_selection,
                'journey_date': journey_date,
            }
        }).then(function (data) {
            self.state.route_line_list = data['route_line_lst'];
            var route_line_lst = self.state.route_line_list;

            var routeBlock = document.getElementById("route_line_block");
            var noRouteMsg = document.getElementById("no_route_msg");
            var selectedSeatBlock = document.getElementById("selected_seat_block_id");
            var seatLayoutWrapper = document.getElementById("busSeatlayout_wrapper");
            var tbody = document.querySelector("#route_line_lst tbody");
            tbody.innerHTML = '';

            if (selectedSeatBlock) selectedSeatBlock.style.display = 'none';
            if (seatLayoutWrapper) seatLayoutWrapper.style.display = 'none';

            if (!route_line_lst || route_line_lst.length === 0) {
                routeBlock.style.display = 'none';
                noRouteMsg.style.display = 'block';
                return;
            } else {
                routeBlock.style.display = 'block';
                noRouteMsg.style.display = 'none';
            }

            for (var i = 0; i < route_line_lst.length; i++) {
                var row = document.createElement("tr");
                var route = route_line_lst[i];
                self.state.route_id = route['route_id']; // keep using route_id internally

                for (var key in route) {
                    // Skip internal ID fields from being displayed in the table
                    if (key !== 'id' && key !== 'route_id') {
                        var cell = document.createElement("td");
                        if (Array.isArray(route[key]) && route[key].length === 2) {
                            cell.textContent = route[key][1];
                        } else if (!route[key]) {
                            cell.textContent = '-';
                        } else {
                            cell.textContent = route[key];
                        }
                        row.appendChild(cell);
                    }
                }

                var btnCell = document.createElement("td");
                const newButton = document.createElement('button');
                newButton.textContent = 'Book Now';
                newButton.value = self.state.route_id;
                newButton.className = "btn btn-primary p-2";
                newButton.style = "background-color: #71639e; color: white;";

                newButton.addEventListener("click", async function () {
                    console.log("Clicked on route ID:", this.value);
                    self.state.main_route_id = this.value;

                    // Show layout wrapper
                    if (seatLayoutWrapper) seatLayoutWrapper.style.display = 'block';

                    // Show selected seat block ONLY if seat layout wrapper is visible
                    if (seatLayoutWrapper && seatLayoutWrapper.style.display === 'block') {
                        if (selectedSeatBlock) selectedSeatBlock.style.display = 'block';
                    } else {
                        if (selectedSeatBlock) selectedSeatBlock.style.display = 'none';
                    }

                    await self.prepareBusLayout();
                });

                btnCell.appendChild(newButton);
                row.appendChild(btnCell);

                tbody.appendChild(row);
            }
        });
    }

    async prepareBusLayout() {
        var busTypeEl = document.querySelector('#bus_type_selection');
        var journeyDateEl = document.querySelector('#journey_date');
        var startPointEl = document.querySelector('#bus_start_point_selection');
        var endPointEl = document.querySelector('#bus_end_point_selection');

        if (!busTypeEl || !journeyDateEl || !startPointEl || !endPointEl) {
            console.warn("One or more filter elements not available in DOM yet.");
            return;
        }

        var bus_type_selection = busTypeEl.value;
    
        var journey_date_selection = journeyDateEl.value;
        var start_point_selection = startPointEl.value;
        var end_point_selection = endPointEl.value;
        // var bus_type_selection = document.querySelector('#bus_type_selection').value;
        // console.log("================================ddddddd")
        // var journey_date_selection = document.querySelector('#journey_date').value;
        // var start_point_selection = document.querySelector('#bus_start_point_selection').value;
        // var end_point_selection = document.querySelector('#bus_end_point_selection').value;
        var route_id = this.state.main_route_id;

        let response = await rpc("/bus/layout", {
            'data': {
                'bus_type': bus_type_selection,
                'route_id': route_id || 0,
                'journey_date': journey_date_selection,
                'start_point': start_point_selection,
                'end_point': end_point_selection,
            }
        });
        const startTimes = this.state.route_line_list.map(route => route.start_time);

        this.state.booked_seat_ids = response.booked_seat_ids;
        this.state.route_price = response.route_price;
        this.state.service_class_type = response.service_class;
        this.state.dept_time = response.dept_time;
        let combinedRouteElement = document.getElementById("start_to_end");

        if (combinedRouteElement && response.start_point && response.end_point) {
            combinedRouteElement.style.display = "block";
            combinedRouteElement.textContent = `${response.start_point} - ${response.end_point}`;
        } else if (combinedRouteElement) {
            combinedRouteElement.style.display = "none";
        }
        let journey_date = document.getElementById('journey_date_id');
        let total_fare = document.getElementById('total_fare_id');
        let service_class = document.getElementById('service_class_id');
        let bus_ref_no = document.getElementById("bus_reference_id");
        let route_dept_time = document.getElementById('dept_time_id');

        this.state.ticket_no = 'REF' + Math.floor(100000 + Math.random() * 900000);

        let dateObj = new Date(journey_date_selection);

        let day = String(dateObj.getDate()).padStart(2, '0');
        let month = String(dateObj.getMonth() + 1).padStart(2, '0');
        let year = dateObj.getFullYear();
        let formattedDate = `${day}-${month}-${year}`;

        if (journey_date_selection) {
            journey_date.style.display = "block";
            journey_date.textContent = `${formattedDate}`;
        } else if (journey_date) {
            journey_date.style.display = "none";
        }

        if (bus_ref_no) {
            bus_ref_no.style.display = "block";
            bus_ref_no.textContent = `${this.state.ticket_no}`;
        } else if (bus_ref_no) {
            bus_ref_no.style.display = "none";
        }

        if (route_dept_time) {
            route_dept_time.style.display = "block";
            route_dept_time.textContent = `${this.state.dept_time}`;
        } else if (route_dept_time) {
            route_dept_time.style.display = "none";
        }

        if (total_fare) {
            total_fare.style.display = "block";
            total_fare.textContent = `${this.state.route_price}`;
        } else if (total_fare) {
            total_fare.style.display = "none";
        }

        if (service_class) {
            service_class.style.display = "block";
            service_class.textContent = `${this.state.service_class_type}`;
        } else if (service_class) {
            service_class.style.display = "none";
        }

        let totalRow = response.total_row || 10;
        let layout = response.row_layout || "2-2";
        let seats = response.seats || [];

        if (!this.state.route_line_list || Object.keys(this.state.route_line_list).length === 0) {
            const table = document.getElementById("busSeatlayout");
            if (table) table.style.display = "none";
            showLegacySeatGrid(true);
            return;
        }

        const malla = response.malla;
        if (
            malla &&
            malla.has_template &&
            Array.isArray(malla.floors) &&
            malla.floors.length > 0
        ) {
            const mf = malla.floors;
            await paintDashboardTemplateMalla(this, mf, Number(mf[0].floorKey));
            return;
        }

        let tbody = document.querySelector("#busSeatlayout tbody");
        let table = document.getElementById("busSeatlayout");
        if (!tbody || !table) return;

        await paintDashboardSeatGrid(this, totalRow, layout, seats);
    }


    async createSeatCheckbox(seat, isLeft) {
        const label = document.createElement("label");
        label.className = "bus-dash-seat-malla-control";
        label.style.cssText = "display:block;margin:0;position:relative;cursor:pointer;";

        const checkbox = document.createElement("input");
        checkbox.type = "checkbox";
        checkbox.dataset.seatNumber = seat.seat_number;
        checkbox.dataset.seatId = seat.seat_id;
        checkbox.title = `${seat.seat_number}`;
        checkbox.style.cssText =
            "position:absolute;inset:0;opacity:0;width:100%;height:100%;margin:0;cursor:pointer;z-index:2;";

        const inner = document.createElement("div");
        inner.className = "o_m_cell_inner o_m_type_seat";
        inner.innerHTML = BUS_DASH_SEAT_SVG;
        const numer = document.createElement("span");
        numer.className = "o_m_numer";
        numer.textContent = `${seat.seat_number}`;
        inner.appendChild(numer);
        if (seat.fare_label != null && String(seat.fare_label).trim() !== "") {
            const fareSpan = document.createElement("span");
            fareSpan.className = "o_m_fare_lbl";
            fareSpan.textContent = `${seat.fare_label}`;
            inner.appendChild(fareSpan);
        }

        const booked = this.state.booked_seat_ids.includes(seat.seat_id);
        if (booked) {
            checkbox.checked = true;
            checkbox.disabled = true;
            inner.classList.remove("o_m_type_seat");
            inner.classList.add("bus-dash-seat-booked");
            label.style.pointerEvents = "none";
            label.style.cursor = "default";
        }

        label.appendChild(checkbox);
        label.appendChild(inner);

        if (!checkbox.disabled) {
            checkbox.addEventListener("change", (e) => {
                const seatNo = e.target.dataset.seatNumber;
                const seatId = e.target.dataset.seatId;

                if (e.target.checked) {
                    if (!this.state.selectedSeats.includes(seatNo)) {
                        this.state.selectedSeats.push(seatNo);
                    }
                    if (!this.state.selectedSeatIds.includes(seatId)) {
                        this.state.selectedSeatIds.push(seatId);
                    }
                    inner.classList.add("bus-dash-seat-selected");
                } else {
                    this.state.selectedSeats = this.state.selectedSeats.filter((s) => s !== seatNo);
                    this.state.selectedSeatIds = this.state.selectedSeatIds.filter((id) => id !== seatId);
                    inner.classList.remove("bus-dash-seat-selected");
                }

                const viewContainer = document.getElementById("selected_seats_id_list");
                const viewContainer1 = document.getElementById("selected_seats_list");
                if (viewContainer) {
                    viewContainer.textContent =
                        this.state.selectedSeatIds.length > 0
                            ? `Seat ${this.state.selectedSeatIds.join(", ")}`
                            : "None";
                }
                if (viewContainer1) {
                    viewContainer1.textContent =
                        this.state.selectedSeats.length > 0
                            ? `Seat ${this.state.selectedSeats.join(", ")}`
                            : "None";
                }
            });
        }

        return label;
    }

    async getUserData(ev) {
        var self = this;
        await rpc("/get/user_detail", {
            'data': {}
        }).then(function (data) {
            self.state.user_img = data['user_img']
            self.state.user_name = data['user_name']
        })
    }


    bookSeatButton(e) {
        var start_point_selection = document.querySelector('#bus_start_point_selection').value;
        var end_point_selection = document.querySelector('#bus_end_point_selection').value;
        var journey_date = document.querySelector('#journey_date').value;
        e.stopPropagation();
        e.preventDefault();
        var options = {
            on_reverse_breadcrumb: this.on_reverse_breadcrumb,
        };
        this.action.doAction({
            name: _t(" Passenger Detail"),
            type: 'ir.actions.act_window',
            res_model: 'passenger.detail',
            view_mode: 'form',
            views: [
                [false, 'form']
            ],
            target: 'new',
            context: {
                selected_seats: this.state.selectedSeatIds,
                start_point: start_point_selection,
                end_point: end_point_selection,
                route_id: this.state.main_route_id,
                journey_date: journey_date,
                ticket_number: this.state.ticket_no,
                price: this.state.route_price,
            }
        }, options)
        return true
    }

}


busDashboard.template = "busDashboard"
registry.category("actions").add("open_bus_dashboard", busDashboard)
