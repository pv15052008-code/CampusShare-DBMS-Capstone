
// CampusShare Admin Dashboard Controller

let currentAdmin = null;
let adminBookingFilter = "All";
let adminResourceFilter = "All";
let alertTimer;

// Page initialization

function getBasePath() {
  return window.location.pathname.includes("/CampusShare")
    ? "/CampusShare/"
    : "/";
}

document.addEventListener("DOMContentLoaded", () => {

  const userStr = localStorage.getItem("campus_user");
  const base = getBasePath();

  try {
    currentAdmin = JSON.parse(userStr || "null");
  } catch {
    currentAdmin = null;
  }

  if (!currentAdmin) {
    window.location.href = `${base}index.html`;
    return;
  }

  if (currentAdmin.role !== "admin") {
    alert("Unauthorized access. Admin privileges required.");
    window.location.href = `${base}dashboard.html`;
    return;
  }

  document.getElementById("admin-name").textContent =
    currentAdmin.Name || "Admin";

  loadAdminData();
});

// Logout

function handleAdminLogout() {

  localStorage.removeItem("campus_user");

  window.location.href = `${getBasePath()}index.html`;
}

// Alert messages

function showAdminAlert(message, type = "success") {

  const alertEl = document.getElementById("admin-alert");

  clearTimeout(alertTimer);

  alertEl.className = `alert alert-${type}`;
  alertEl.textContent = message;
  alertEl.style.display = "block";

  alertTimer = setTimeout(() => {
    alertEl.style.display = "none";
  }, 3500);
}

// Clickable statistics cards

function openAdminStat(section, filter = "All", cardId = null) {

  adminBookingFilter =
    section === "bookings" ? filter : "All";

  adminResourceFilter =
    section === "inventory" ? filter : "All";

  document.querySelectorAll(".stat-card").forEach(card => {
    card.classList.remove("selected-stat");
  });

  if (cardId) {

    const selectedCard = document.getElementById(cardId);

    if (selectedCard) {
      selectedCard.classList.add("selected-stat");
    }
  }

  updateFilterButtons();

  switchAdminTab(section);

  const target = document.getElementById(
    "section-admin-" + section
  );

  if (target) {

    target.scrollIntoView({
      behavior: "smooth",
      block: "start"
    });
  }
}

// Highlight selected filters

function updateFilterButtons() {

  document.querySelectorAll(
    "#booking-filters button"
  ).forEach(button => {

    button.classList.toggle(
      "active",
      button.dataset.filter === adminBookingFilter
    );
  });

  document.querySelectorAll(
    "#inventory-filters button"
  ).forEach(button => {

    button.classList.toggle(
      "active",
      button.dataset.filter === adminResourceFilter
    );
  });
}

// Switch dashboard sections

function switchAdminTab(tab) {

  const sections = [
    "bookings",
    "inventory",
    "students"
  ];

  sections.forEach(section => {

    const button = document.getElementById(
      "tab-admin-" + section
    );

    const content = document.getElementById(
      "section-admin-" + section
    );

    button.classList.toggle("active", section === tab);

    content.style.display =
      section === tab ? "block" : "none";
  });

  if (tab === "bookings") {
    loadBookings();
  }

  if (tab === "inventory") {
    loadInventory();
  }

  if (tab === "students") {
    loadStudents();
  }
}

// Load all dashboard data

async function loadAdminData() {

  await Promise.all([
    loadStats(),
    loadBookings(),
    loadInventory(),
    loadStudents()
  ]);
}

// Dashboard statistics

async function loadStats() {

  try {

    const data = await window.apiCall("/api/admin/stats");

    if (!data.success) {
      throw new Error("Could not load statistics.");
    }

    document.getElementById("stat-students").textContent =
      data.stats.total_students;

    document.getElementById("stat-resources").textContent =
      data.stats.total_resources;

    document.getElementById("stat-pending").textContent =
      data.stats.pending_bookings;

    document.getElementById("stat-active").textContent =
      data.stats.active_loans;

  } catch (err) {

    console.error("Statistics error:", err);

    ["students", "resources", "pending", "active"]
      .forEach(id => {
        document.getElementById("stat-" + id).textContent = "—";
      });
  }
}

// Booking management

async function loadBookings() {

  const tbody = document.getElementById(
    "admin-bookings-tbody"
  );

  try {

    const data = await window.apiCall("/api/bookings");

    if (!data.success) {
      throw new Error("Could not load bookings.");
    }

    // Filter bookings according to selected card

    const bookings = data.bookings.filter(booking =>

      adminBookingFilter === "All" ||

      booking.Booking_Status === adminBookingFilter
    );

    const heading = document.getElementById(
      "booking-heading"
    );

    heading.textContent =
      adminBookingFilter === "All"
        ? `All Booking Requests (${bookings.length})`
        : `${adminBookingFilter} Bookings (${bookings.length})`;

    tbody.innerHTML = "";

    if (bookings.length === 0) {

      tbody.innerHTML = `
        <tr>
          <td colspan="9"
              style="text-align:center;padding:2rem;color:#64748b;">
            No matching booking requests found.
          </td>
        </tr>
      `;

      return;
    }

    bookings.forEach(b => {

      const status = b.Booking_Status;

      const statusClass =
        "status-" + String(status).toLowerCase();

      const tr = document.createElement("tr");

      tr.innerHTML = `
        <td><strong>#${escapeHtml(b.Booking_ID)}</strong></td>

        <td>
          <strong>${escapeHtml(b.Student_Name)}</strong>
          <br>
          <small style="color:#64748b;">
            ${escapeHtml(b.Student_Email)}
          </small>
        </td>

        <td>${escapeHtml(b.Student_Branch)}</td>

        <td>
          <strong>${escapeHtml(b.Resource_Name)}</strong>
        </td>

        <td>
          <span class="category-tag">
            ${escapeHtml(b.Category_Name)}
          </span>
        </td>

        <td>${escapeHtml(b.Booking_Date)}</td>

        <td>${escapeHtml(b.Return_Date)}</td>

        <td>
          <span class="status-badge ${escapeHtml(statusClass)}">
            ● ${escapeHtml(status)}
          </span>
        </td>
      `;

      const actionCell = document.createElement("td");

      actionCell.style.whiteSpace = "nowrap";

      if (status === "Pending") {

        const approve = document.createElement("button");

        approve.className = "btn btn-success btn-sm";
        approve.textContent = "✓ Approve";
        approve.style.marginRight = "5px";

        approve.onclick = () =>
          updateBookingStatus(b.Booking_ID, "Approved");

        const reject = document.createElement("button");

        reject.className = "btn btn-danger btn-sm";
        reject.textContent = "✕ Reject";

        reject.onclick = () =>
          updateBookingStatus(b.Booking_ID, "Rejected");

        actionCell.append(approve, reject);

      } else if (status === "Approved") {

        const returnButton = document.createElement("button");

        returnButton.className = "btn btn-outline btn-sm";
        returnButton.textContent = "Mark Returned";

        returnButton.onclick = () =>
          updateBookingStatus(b.Booking_ID, "Returned");

        actionCell.appendChild(returnButton);

      } else {

        actionCell.textContent = "Completed";
        actionCell.style.color = "#64748b";
      }

      tr.appendChild(actionCell);

      tbody.appendChild(tr);
    });

  } catch (err) {

    console.error("Booking error:", err);

    tbody.innerHTML = `
      <tr>
        <td colspan="9"
            style="text-align:center;color:red;padding:20px;">
          Error loading bookings.
        </td>
      </tr>
    `;
  }
}

// Approve, reject or return booking

async function updateBookingStatus(bookingId, status) {

  try {

    const data = await window.apiCall(
      "/api/bookings/status",
      {
        method: "POST",

        headers: {
          "Content-Type": "application/json"
        },

        body: JSON.stringify({
          booking_id: bookingId,
          status: status
        })
      }
    );

    if (data.success) {

      showAdminAlert(
        `Booking #${bookingId} successfully updated to ${status}.`
      );

      await Promise.all([
        loadStats(),
        loadBookings(),
        loadInventory()
      ]);

    } else {

      showAdminAlert(
        data.message || "Operation failed.",
        "error"
      );
    }

  } catch (err) {

    showAdminAlert(
      "Server error while updating booking.",
      "error"
    );
  }
}

// Resource inventory management

async function loadInventory() {

  const tbody = document.getElementById(
    "admin-inventory-tbody"
  );

  try {

    const data = await window.apiCall("/api/resources");

    if (!data.success) {
      throw new Error("Could not load inventory.");
    }

    const resources = data.resources.filter(resource =>

      adminResourceFilter === "All" ||

      resource.Availability_Status === adminResourceFilter
    );

    document.getElementById(
      "inventory-heading"
    ).textContent =
      adminResourceFilter === "All"
        ? `All Campus Resources (${resources.length})`
        : `${adminResourceFilter} Resources (${resources.length})`;

    tbody.innerHTML = "";

    if (resources.length === 0) {

      tbody.innerHTML = `
        <tr>
          <td colspan="6"
              style="text-align:center;padding:2rem;color:#64748b;">
            No matching resources found.
          </td>
        </tr>
      `;

      return;
    }

    resources.forEach(r => {

      const status = r.Availability_Status;

      const statusClass =
        "status-" + String(status).toLowerCase();

      const tr = document.createElement("tr");

      tr.innerHTML = `
        <td>#${escapeHtml(r.Resource_ID)}</td>

        <td>
          <strong>${escapeHtml(r.Resource_Name)}</strong>
        </td>

        <td>
          <span class="category-tag">
            ${escapeHtml(r.Category_Name)}
          </span>
        </td>

        <td>
          ${escapeHtml(r.Owner_Name)}
          (${escapeHtml(r.Owner_Email)})
        </td>

        <td>
          <span class="status-badge ${escapeHtml(statusClass)}">
            ● ${escapeHtml(status)}
          </span>
        </td>
      `;

      const actionCell = document.createElement("td");

      const deleteButton = document.createElement("button");

      deleteButton.className = "btn btn-danger btn-sm";

      deleteButton.textContent = "Delete";

      deleteButton.onclick = () => {

        deleteResource(
          r.Resource_ID,
          r.Resource_Name
        );
      };

      actionCell.appendChild(deleteButton);

      tr.appendChild(actionCell);

      tbody.appendChild(tr);
    });

  } catch (err) {

    console.error("Inventory error:", err);

    tbody.innerHTML = `
      <tr>
        <td colspan="6"
            style="text-align:center;color:red;padding:20px;">
          Error loading inventory.
        </td>
      </tr>
    `;
  }
}

// Delete a resource

async function deleteResource(resourceId, name) {

  const confirmed = confirm(
    `Are you sure you want to delete "${name}"? Associated bookings may also be removed.`
  );

  if (!confirmed) {
    return;
  }

  try {

    const data = await window.apiCall(
      `/api/resources/${resourceId}`,
      {
        method: "DELETE"
      }
    );

    if (data.success) {

      showAdminAlert(
        `Resource #${resourceId} deleted successfully.`
      );

      await Promise.all([
        loadStats(),
        loadInventory(),
        loadBookings()
      ]);

    } else {

      showAdminAlert(
        data.message || "Failed to delete resource.",
        "error"
      );
    }

  } catch (err) {

    showAdminAlert(
      "Server error deleting resource.",
      "error"
    );
  }
}

// Registered student directory

async function loadStudents() {

  const tbody = document.getElementById(
    "admin-students-tbody"
  );

  try {

    const data = await window.apiCall("/api/students");

    if (!data.success) {
      throw new Error("Could not load students.");
    }

    tbody.innerHTML = "";

    if (data.students.length === 0) {

      tbody.innerHTML = `
        <tr>
          <td colspan="5"
              style="text-align:center;padding:2rem;color:#64748b;">
            No registered students found.
          </td>
        </tr>
      `;

      return;
    }

    data.students.forEach(s => {

      const tr = document.createElement("tr");

      tr.innerHTML = `
        <td>#${escapeHtml(s.Student_ID)}</td>

        <td>
          <strong>${escapeHtml(s.Name)}</strong>
        </td>

        <td>${escapeHtml(s.Email)}</td>

        <td>${escapeHtml(s.Branch)}</td>

        <td>Year ${escapeHtml(s.Year)}</td>
      `;

      tbody.appendChild(tr);
    });

  } catch (err) {

    console.error("Student directory error:", err);

    tbody.innerHTML = `
      <tr>
        <td colspan="5"
            style="text-align:center;color:red;padding:20px;">
          Error loading student records.
        </td>
      </tr>
    `;
  }
}

// Prevent HTML injection when displaying database values

function escapeHtml(value) {

  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// ========================================================
// AUTOMATIC ADMIN DASHBOARD UPDATES
// ========================================================

let csAdminRefreshing = false;

async function csRefreshAdminDashboard() {

    if (
        document.hidden ||
        csAdminRefreshing ||
        !currentAdmin
    ) {
        return;
    }

    csAdminRefreshing = true;

    try {

        await loadAdminData();

    } catch (error) {

        console.error(
            "Admin automatic refresh failed:",
            error
        );

    } finally {

        csAdminRefreshing = false;
    }
}

document.addEventListener("DOMContentLoaded", () => {

    const user = JSON.parse(
        localStorage.getItem("campus_user") || "null"
    );

    if (!user || user.role !== "admin") {
        return;
    }

    const indicator = document.createElement("div");

    indicator.style.cssText = `
        display:flex;
        align-items:center;
        gap:8px;
        color:#16a34a;
        font-size:13px;
        margin-bottom:15px;
    `;

    indicator.innerHTML = `
        <span style="
            display:inline-block;
            width:9px;
            height:9px;
            background:#22c55e;
            border-radius:50%;
        "></span>

        Automatic updates enabled
    `;

    const stats = document.querySelector(".stats-grid");

    if (stats) {
        stats.before(indicator);
    }

    setInterval(
        csRefreshAdminDashboard,
        5000
    );
});

window.addEventListener("focus", () => {
    csRefreshAdminDashboard();
});

// ============================================================
// CAMPUSSHARE - ADVANCED ADMIN SEARCH, FILTER & SORT
// ============================================================

(() => {

    const itemTypes = {
        "Printers": /\b(printer|printers|laserjet|deskjet|pixma)\b/i,
        "Guitars": /\b(guitar|guitars|ukulele)\b/i,
        "Laptops": /\b(laptop|laptops|macbook|thinkpad|notebook)\b/i,
        "Cameras": /\b(camera|cameras|dslr|webcam|gopro)\b/i,
        "Calculators": /\b(calculator|calculators)\b/i,
        "Books": /\b(book|books|textbook|handbook|guide)\b/i,
        "Projectors": /\b(projector|projectors)\b/i,
        "Keyboards": /\b(keyboard|keyboards)\b/i,
        "Mouse": /\b(mouse|mice)\b/i,
        "Headphones": /\b(headphone|headphones|headset|earphones)\b/i,
        "Speakers": /\b(speaker|speakers)\b/i,
        "Microphones": /\b(microphone|microphones|mic)\b/i,
        "Arduino": /\barduino\b/i,
        "Raspberry Pi": /\braspberry pi\b/i,
        "Sensors": /\b(sensor|sensors)\b/i,
        "Lab Equipment": /\b(multimeter|oscilloscope|breadboard|microscope)\b/i,
        "Sports Equipment": /\b(football|basketball|cricket|badminton|racket|volleyball)\b/i,
        "Networking": /\b(router|switch|ethernet)\b/i,
        "Engineering Tools": /\b(caliper|screwdriver|toolkit|soldering|wrench)\b/i,
        "Study Rooms": /\b(study room|meeting room|seminar room)\b/i,
        "Monitors": /\b(monitor|monitors|display)\b/i,
        "Tablets": /\b(tablet|tablets|ipad)\b/i,
        "Tripods": /\b(tripod|tripods)\b/i,
        "Art Supplies": /\b(paint|painting|brush|canvas|sketch)\b/i
    };

    const get = id => document.getElementById(id);

    const normalize = value =>
        String(value ?? "").trim().toLowerCase();

    // ========================================================
    // CREATE STYLES
    // ========================================================

    function installStyles() {

        if (get("admin-advanced-filter-styles")) return;

        const style = document.createElement("style");

        style.id = "admin-advanced-filter-styles";

        style.textContent = `
            .admin-advanced-filters {
                display: flex;
                flex-wrap: wrap;
                align-items: flex-end;
                gap: 12px;
                padding: 18px;
                margin: 15px 0;
                background: #f8fafc;
                border: 1px solid #e2e8f0;
                border-radius: 12px;
            }

            .admin-advanced-field {
                flex: 1;
                min-width: 145px;
            }

            .admin-advanced-search {
                flex: 2;
                min-width: 240px;
            }

            .admin-advanced-field label {
                display: block;
                font-size: 13px;
                font-weight: 600;
                color: #334155;
                margin-bottom: 6px;
            }

            .admin-advanced-field input,
            .admin-advanced-field select {
                width: 100%;
                box-sizing: border-box;
            }

            .admin-filter-count {
                font-size: 13px;
                color: #64748b;
                margin: 10px 0 15px;
            }

            .admin-filter-empty {
                display: none;
                text-align: center;
                padding: 25px;
                color: #64748b;
            }

            @media (max-width: 600px) {

                .admin-advanced-field,
                .admin-advanced-search {
                    min-width: 100%;
                }

                .admin-advanced-filters button {
                    width: 100%;
                }
            }
        `;

        document.head.appendChild(style);
    }

    // ========================================================
    // HELPER FUNCTIONS
    // ========================================================

    function cellText(row, index) {

        return row.cells[index]?.textContent.trim() || "";
    }

    function rowId(row) {

        return Number(
            cellText(row, 0).replace(/\D/g, "")
        ) || 0;
    }

    function compareText(a, b) {

        return a.localeCompare(b, undefined, {
            numeric: true,
            sensitivity: "base"
        });
    }

    function getColumn(table, pattern, fallback) {

        const headers = Array.from(
            table.querySelectorAll("thead th")
        );

        const index = headers.findIndex(header =>
            pattern.test(header.textContent.trim())
        );

        return index >= 0 ? index : fallback;
    }

    function createField(label, control) {

        const field = document.createElement("div");

        field.className = "admin-advanced-field";

        const title = document.createElement("label");

        title.textContent = label;

        title.htmlFor = control.id;

        field.append(title, control);

        return field;
    }

    function createSelect(id, options) {

        const select = document.createElement("select");

        select.id = id;

        select.className = "form-control";

        options.forEach(([value, label]) => {

            const option = document.createElement("option");

            option.value = value;

            option.textContent = label;

            select.appendChild(option);
        });

        return select;
    }

    function updateOptions(select, values, defaultLabel) {

        const previous = select.value;

        const unique = [...new Set(values)]
            .filter(Boolean)
            .sort(compareText);

        // Preserve selected filters during auto-refresh.

        if (previous && !unique.includes(previous)) {

            unique.push(previous);
        }

        select.replaceChildren();

        const first = document.createElement("option");

        first.value = "";

        first.textContent = defaultLabel;

        select.appendChild(first);

        unique.forEach(value => {

            const option = document.createElement("option");

            option.value = value;

            option.textContent = value;

            select.appendChild(option);
        });

        select.value = previous;
    }

    // ========================================================
    // INSTALL FILTERS FOR EACH ADMIN TABLE
    // ========================================================

    function installTableFilters(section, tbodyId) {

        const tbody = get(tbodyId);

        if (!tbody) return;

        if (get(section + "-advanced-filters")) return;

        const table = tbody.closest("table");

        if (!table) return;

        const wrapper =
            table.closest(".table-container") || table;

        const panel = document.createElement("div");

        panel.id = section + "-advanced-filters";

        panel.className = "admin-advanced-filters";

        const search = document.createElement("input");

        search.id = section + "-advanced-search";

        search.type = "search";

        search.className = "form-control";

        const searchField = createField("Search", search);

        searchField.classList.add("admin-advanced-search");

        panel.appendChild(searchField);

        const filters = {};

        let sortOptions = [];

        let columns = {};

        function addFilter(key, label, options) {

            const select = createSelect(
                section + "-" + key,
                options
            );

            filters[key] = select;

            panel.appendChild(
                createField(label, select)
            );

            return select;
        }

        // ====================================================
        // RESOURCE INVENTORY
        // ====================================================

        if (section === "inventory") {

            search.placeholder =
                "Search printers, guitars, owners, resources...";

            columns = {
                name: getColumn(table, /resource name|^resource$/i, 1),
                category: getColumn(table, /category/i, 2),
                owner: getColumn(table, /owner/i, 3),
                status: getColumn(table, /status|availability/i, 4)
            };

            addFilter("type", "Item Type", [

                ["", "All Item Types"],

                ...Object.keys(itemTypes)
                    .sort()
                    .map(type => [type, type]),

                ["Other", "Other Resources"]
            ]);

            addFilter("category", "Category", [
                ["", "All Categories"]
            ]);

            addFilter("status", "Availability", [
                ["", "All Statuses"],
                ["Available", "Available"],
                ["Booked", "Booked"],
                ["Maintenance", "Maintenance"]
            ]);

            sortOptions = [
                ["default", "Default Order"],
                ["newest", "Newest First"],
                ["oldest", "Oldest First"],
                ["az", "Resource Name: A-Z"],
                ["za", "Resource Name: Z-A"],
                ["available", "Available First"],
                ["category", "Category: A-Z"],
                ["owner", "Owner Name: A-Z"]
            ];
        }

        // ====================================================
        // BOOKING MANAGEMENT
        // ====================================================

        if (section === "bookings") {

            search.placeholder =
                "Search booking ID, borrower, resource...";

            columns = {
                borrower: getColumn(table, /borrower|student name|^student$/i, 1),
                branch: getColumn(table, /branch|department/i, 2),
                name: getColumn(table, /resource/i, 3),
                category: getColumn(table, /category/i, 4),
                date: getColumn(table, /booking date|request date/i, 5),
                due: getColumn(table, /return|due date/i, 6),
                status: getColumn(table, /status/i, 7)
            };

            addFilter("status", "Booking Status", [
                ["", "All Bookings"],
                ["Pending", "Pending"],
                ["Approved", "Approved"],
                ["Rejected", "Rejected"],
                ["Returned", "Returned"]
            ]);

            addFilter("category", "Resource Category", [
                ["", "All Categories"]
            ]);

            sortOptions = [
                ["default", "Default Order"],
                ["newest", "Newest Booking ID"],
                ["oldest", "Oldest Booking ID"],
                ["latest-date", "Latest Request Date"],
                ["earliest-date", "Earliest Request Date"],
                ["due", "Return Date: Earliest First"],
                ["borrower", "Borrower Name: A-Z"],
                ["az", "Resource Name: A-Z"],
                ["pending", "Pending First"]
            ];
        }

        // ====================================================
        // REGISTERED STUDENTS
        // ====================================================

        if (section === "students") {

            search.placeholder =
                "Search student ID, name, email, branch...";

            columns = {
                name: getColumn(table, /name/i, 1),
                email: getColumn(table, /email/i, 2),
                branch: getColumn(table, /branch/i, 3),
                year: getColumn(table, /year/i, 4)
            };

            addFilter("branch", "Branch", [
                ["", "All Branches"]
            ]);

            addFilter("year", "Academic Year", [
                ["", "All Years"],
                ["1", "First Year"],
                ["2", "Second Year"],
                ["3", "Third Year"],
                ["4", "Fourth Year"]
            ]);

            sortOptions = [
                ["default", "Default Order"],
                ["newest", "Recently Registered"],
                ["oldest", "Oldest Registered"],
                ["az", "Name: A-Z"],
                ["za", "Name: Z-A"],
                ["branch", "Branch: A-Z"],
                ["year", "Academic Year"]
            ];
        }

        const sort = addFilter(
            "sort",
            "Sort By",
            sortOptions
        );

        const clear = document.createElement("button");

        clear.type = "button";

        clear.className = "btn btn-outline";

        clear.textContent = "Clear Filters";

        panel.appendChild(clear);

        const count = document.createElement("div");

        count.className = "admin-filter-count";

        const empty = document.createElement("div");

        empty.className = "admin-filter-empty";

        empty.textContent =
            "No matching records. Try changing your filters.";

        wrapper.before(panel, count);

        wrapper.after(empty);

        let observer;

        let updating = false;

        // ====================================================
        // APPLY SEARCH, FILTERS AND SORTING
        // ====================================================

        function applyFilters() {

            if (updating) return;

            updating = true;

            if (observer) observer.disconnect();

            try {

                const rows = Array.from(tbody.rows)
                    .filter(row =>
                        row.cells.length > 1 &&
                        !row.querySelector("td[colspan]")
                    );

                rows.forEach((row, index) => {

                    if (!row.dataset.originalOrder) {

                        row.dataset.originalOrder =
                            String(index + 1);
                    }
                });

                if (filters.category) {

                    updateOptions(
                        filters.category,
                        rows.map(row =>
                            cellText(row, columns.category)
                        ),
                        "All Categories"
                    );
                }

                if (filters.branch) {

                    updateOptions(
                        filters.branch,
                        rows.map(row =>
                            cellText(row, columns.branch)
                        ),
                        "All Branches"
                    );
                }

                const keyword = normalize(search.value);

                let visible = 0;

                function hasStatus(row, status) {

                    const text = cellText(
                        row,
                        columns.status
                    );

                    return new RegExp(
                        "\\b" + status + "\\b",
                        "i"
                    ).test(text);
                }

                rows.forEach(row => {

                    let matches = normalize(
                        row.textContent
                    ).includes(keyword);

                    // Item type filter

                    if (filters.type?.value) {

                        const name = cellText(
                            row,
                            columns.name
                        );

                        const type = filters.type.value;

                        if (type === "Other") {

                            matches = matches &&
                                !Object.values(itemTypes)
                                    .some(pattern =>
                                        pattern.test(name)
                                    );

                        } else {

                            matches = matches &&
                                itemTypes[type].test(name);
                        }
                    }

                    // Category filter

                    if (filters.category?.value) {

                        matches = matches &&
                            cellText(row, columns.category)
                            === filters.category.value;
                    }

                    // Availability or booking status

                    if (filters.status?.value) {

                        matches = matches &&
                            hasStatus(
                                row,
                                filters.status.value
                            );
                    }

                    // Student branch

                    if (filters.branch?.value) {

                        matches = matches &&
                            cellText(row, columns.branch)
                            === filters.branch.value;
                    }

                    // Student academic year

                    if (filters.year?.value) {

                        const year = cellText(
                            row,
                            columns.year
                        ).replace(/\D/g, "");

                        matches = matches &&
                            year === filters.year.value;
                    }

                    row.style.display =
                        matches ? "" : "none";

                    if (matches) visible++;
                });

                // Sort existing rows without destroying
                // their Approve, Reject or Delete buttons.

                rows.sort((a, b) => {

                    switch (sort.value) {

                        case "newest":

                            return rowId(b) - rowId(a);

                        case "oldest":

                            return rowId(a) - rowId(b);

                        case "az":

                            return compareText(
                                cellText(a, columns.name),
                                cellText(b, columns.name)
                            );

                        case "za":

                            return compareText(
                                cellText(b, columns.name),
                                cellText(a, columns.name)
                            );

                        case "available":

                            return Number(hasStatus(b, "Available"))
                                 - Number(hasStatus(a, "Available"));

                        case "pending":

                            return Number(hasStatus(b, "Pending"))
                                 - Number(hasStatus(a, "Pending"));

                        case "category":

                            return compareText(
                                cellText(a, columns.category),
                                cellText(b, columns.category)
                            );

                        case "owner":

                            return compareText(
                                cellText(a, columns.owner),
                                cellText(b, columns.owner)
                            );

                        case "borrower":

                            return compareText(
                                cellText(a, columns.borrower),
                                cellText(b, columns.borrower)
                            );

                        case "branch":

                            return compareText(
                                cellText(a, columns.branch),
                                cellText(b, columns.branch)
                            );

                        case "year":

                            return compareText(
                                cellText(a, columns.year),
                                cellText(b, columns.year)
                            );

                        case "due":

                            return compareText(
                                cellText(a, columns.due),
                                cellText(b, columns.due)
                            );

                        case "latest-date":

                            return compareText(
                                cellText(b, columns.date),
                                cellText(a, columns.date)
                            );

                        case "earliest-date":

                            return compareText(
                                cellText(a, columns.date),
                                cellText(b, columns.date)
                            );

                        default:

                            return Number(a.dataset.originalOrder)
                                 - Number(b.dataset.originalOrder);
                    }
                });

                rows.forEach(row => tbody.appendChild(row));

                count.textContent =
                    "Showing " + visible +
                    " of " + rows.length + " records";

                empty.style.display =
                    rows.length > 0 && visible === 0
                        ? "block"
                        : "none";

            } finally {

                updating = false;

                if (observer) {

                    observer.observe(tbody, {
                        childList: true
                    });
                }
            }
        }

        // ====================================================
        // EVENT LISTENERS
        // ====================================================

        search.addEventListener("input", applyFilters);

        Object.values(filters).forEach(select => {

            select.addEventListener(
                "change",
                applyFilters
            );
        });

        clear.addEventListener("click", () => {

            search.value = "";

            Object.entries(filters).forEach(([key, select]) => {

                select.value =
                    key === "sort" ? "default" : "";
            });

            applyFilters();
        });

        // Reset advanced filters when the existing
        // dashboard navigation or status buttons are used.

        document.addEventListener("click", event => {

            const button = event.target.closest("button");

            if (!button) return;

            const navigation = button.matches(
                ".stat-card, .view-tab, .admin-filter-bar .btn"
            );

            if (!navigation) return;

            search.value = "";

            Object.entries(filters).forEach(([key, select]) => {

                select.value =
                    key === "sort" ? "default" : "";
            });

            applyFilters();
        });

        // Preserve filters during automatic data refresh.

        observer = new MutationObserver(() => {

            if (!updating) applyFilters();
        });

        observer.observe(tbody, {
            childList: true
        });

        applyFilters();
    }

    // ========================================================
    // INITIALIZE ALL THREE ADMIN SECTIONS
    // ========================================================

    function initializeAdminFilters() {

        installStyles();

        installTableFilters(
            "inventory",
            "admin-inventory-tbody"
        );

        installTableFilters(
            "bookings",
            "admin-bookings-tbody"
        );

        installTableFilters(
            "students",
            "admin-students-tbody"
        );

        console.log(
            "CampusShare advanced admin filters enabled."
        );
    }

    if (document.readyState === "loading") {

        document.addEventListener(
            "DOMContentLoaded",
            initializeAdminFilters
        );

    } else {

        initializeAdminFilters();
    }

})();

// FINAL CAMPUS UPGRADE
(()=>{
const post=(url,body)=>window.apiCall(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
const old=updateBookingStatus;
updateBookingStatus=async function(id,status){if(status!=='Rejected')return old(id,status);const reason=prompt('Rejection reason (required): overdue loans, unavailable resource, damage history, or other explanation');if(!reason?.trim())return;const r=await post('/api/bookings/status',{booking_id:id,status,reason});showAdminAlert(r.message,r.success?'success':'error');if(r.success)await loadAdminData();};
function button(label,fn){const b=document.createElement('button');b.type='button';b.className='btn btn-outline btn-sm';b.textContent=label;b.onclick=fn;return b;}
function display(title,records){const d=document.createElement('dialog');d.style.cssText='width:min(850px,90vw);max-height:80vh;overflow:auto;padding:24px;border:1px solid #aaa;border-radius:12px';const h=document.createElement('h2');h.textContent=title;d.append(h,button('Close',()=>d.close()));for(const r of records){const p=document.createElement('p');p.style.cssText='padding:10px;border-bottom:1px solid #ddd';p.textContent=r.Resource_Name?`#${r.Booking_ID} | ${r.Resource_Name} | ${r.Booking_Status} | Due: ${r.Return_Date} | Returned: ${r.Actual_Return_Date||'Unknown'} | Condition: ${r.Return_Condition||'Not recorded'} | ${r.Rejection_Reason||''} ${r.Inspection_Remarks||''}`:`${r.Created_At} | ${r.Action} | Booking #${r.Booking_ID} | ${r.Details||''}`;d.append(p);if(r.Return_Condition==='Awaiting inspection')d.append(button('Inspect return',async()=>{const condition=prompt('Enter exactly: Good, Minor damage, Major damage, Missing components');if(!condition)return;const remarks=prompt('Inspection remarks')||'';const x=await post('/api/final/inspect',{booking_id:r.Booking_ID,condition,remarks});alert(x.success?'Inspection saved':x.message);if(x.success){d.close();loadAdminData();}}));}if(!records.length)d.append('No records.');document.body.append(d);d.addEventListener('close',()=>d.remove());d.showModal();}
async function open(title,url){const r=await window.apiCall(url);if(r.success)display(title,r.records);else alert(r.message||'Could not load records');}
document.addEventListener('DOMContentLoaded',()=>{const stats=document.querySelector('.stats-grid');if(stats){const bar=document.createElement('div');bar.style.cssText='display:flex;gap:10px;margin:15px 0;flex-wrap:wrap';bar.append(button('Return inspections',async()=>{const r=await window.apiCall('/api/final/history');if(r.success)display('Pending return inspections',r.records.filter(x=>x.Return_Condition==='Awaiting inspection'));else alert(r.message);}),button('Activity history',()=>open('Booking activity','/api/final/activity')));stats.after(bar);}const tbody=document.getElementById('admin-students-tbody');if(tbody)tbody.addEventListener('click',e=>{const row=e.target.closest('tr');const id=row?.cells[0]?.textContent.match(/\d+/)?.[0];if(id)open('Student borrowing history','/api/final/history?student_id='+id);});if(tbody)tbody.style.cursor='pointer';});
})();

// ========================================================
// CAMPUSSHARE - PREMIUM STUDENT BORROWING PROFILE
// ========================================================

(() => {

    const style = document.createElement("style");

    style.textContent = `
        .cs-profile {
            position: fixed;
            inset: 0;
            margin: auto;
            width: min(900px, 94vw);
            max-height: 88vh;
            padding: 0;
            border: 0;
            border-radius: 18px;
            background: #f8fafc;
            color: #0f172a;
            box-shadow: 0 25px 80px rgba(15,23,42,.25);
            overflow: auto;
            box-sizing: border-box;
        }

        .cs-profile::backdrop {
            background: rgba(15,23,42,.55);
            backdrop-filter: blur(4px);
        }

        .cs-profile-header {
            display: flex;
            align-items: center;
            gap: 16px;
            padding: 26px;
            background: white;
            border-bottom: 1px solid #e2e8f0;
        }

        .cs-profile-avatar {
            width: 56px;
            height: 56px;
            border-radius: 16px;
            background: #dbeafe;
            color: #2563eb;
            display: grid;
            place-items: center;
            font-size: 22px;
            font-weight: 800;
            flex-shrink: 0;
        }

        .cs-profile-header h2 {
            font-size: 21px;
            margin: 0 0 5px;
        }

        .cs-profile-subtitle {
            color: #64748b;
            font-size: 13px;
        }

        .cs-profile-close {
            margin-left: auto;
            border: none;
            background: #f1f5f9;
            border-radius: 10px;
            width: 36px;
            height: 36px;
            cursor: pointer;
            font-size: 22px;
            flex-shrink: 0;
        }

        .cs-profile-content {
            padding: 24px;
        }

        .cs-profile-stats {
            display: grid;
            grid-template-columns: repeat(3, 1fr);
            gap: 12px;
            margin-bottom: 26px;
        }

        .cs-profile-stat {
            background: white;
            border: 1px solid #e2e8f0;
            border-radius: 12px;
            padding: 18px;
        }

        .cs-profile-stat strong {
            display: block;
            font-size: 28px;
            margin-bottom: 5px;
        }

        .cs-profile-stat span {
            color: #64748b;
            font-size: 12px;
        }

        .cs-profile-record {
            background: white;
            border: 1px solid #e2e8f0;
            border-radius: 12px;
            padding: 18px;
            margin-bottom: 12px;
        }

        .cs-record-top {
            display: flex;
            justify-content: space-between;
            align-items: center;
            gap: 10px;
        }

        .cs-record-id {
            color: #64748b;
            font-size: 11px;
            font-weight: 700;
            letter-spacing: 1px;
        }

        .cs-record-title {
            font-size: 17px;
            font-weight: 700;
            margin: 12px 0 18px;
        }

        .cs-record-status {
            padding: 5px 12px;
            border-radius: 20px;
            font-size: 12px;
            font-weight: 600;
        }

        .cs-record-details {
            display: grid;
            grid-template-columns: repeat(2, 1fr);
            gap: 16px;
        }

        .cs-record-detail {
            font-size: 14px;
            overflow-wrap: anywhere;
        }

        .cs-record-detail small {
            display: block;
            color: #64748b;
            font-size: 11px;
            margin-bottom: 5px;
        }

        .cs-profile-note {
            padding: 12px;
            background: #f1f5f9;
            border-radius: 8px;
            margin-top: 14px;
            font-size: 13px;
            overflow-wrap: anywhere;
        }

        .cs-profile-footer {
            padding: 16px 24px;
            background: white;
            border-top: 1px solid #e2e8f0;
            display: flex;
            justify-content: flex-end;
        }

        .cs-profile-empty {
            padding: 40px 20px;
            text-align: center;
            color: #64748b;
            background: white;
            border-radius: 12px;
        }

        #admin-students-tbody tr {
            cursor: pointer;
            transition: background .2s;
        }

        #admin-students-tbody tr:hover {
            background: #eff6ff;
        }

        @media(max-width: 600px) {
            .cs-profile-stats {
                grid-template-columns: repeat(2, 1fr);
            }

            .cs-profile-header,
            .cs-profile-content {
                padding: 16px;
            }

            .cs-profile-header h2 {
                font-size: 17px;
            }

            .cs-record-details {
                grid-template-columns: 1fr;
            }
        }
    `;

    document.head.appendChild(style);

    const safe = value => String(value ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");

    function formatDate(value) {

        if (!value) return "Not recorded";

        const parts = String(value).slice(0, 10).split("-");

        if (parts.length !== 3) return String(value);

        const d = new Date(
            Number(parts[0]),
            Number(parts[1]) - 1,
            Number(parts[2])
        );

        return Number.isNaN(d.getTime())
            ? String(value)
            : d.toLocaleDateString("en-GB", {
                day: "numeric",
                month: "short",
                year: "numeric"
            });
    }

    function statusColors(status) {

        const colors = {
            Pending: ["#fef3c7", "#92400e"],
            Approved: ["#dbeafe", "#1d4ed8"],
            Returned: ["#dcfce7", "#166534"],
            Rejected: ["#fee2e2", "#991b1b"]
        };

        return colors[status] || ["#f1f5f9", "#475569"];
    }

    function detail(label, value) {

        return `
            <div class="cs-record-detail">
                <small>${safe(label)}</small>
                ${safe(value)}
            </div>
        `;
    }
window.csOpenBorrowingProfile = openProfile;
    async function openProfile(student) {

        document.getElementById("cs-student-profile")?.remove();

        const dialog = document.createElement("dialog");

        dialog.id = "cs-student-profile";
        dialog.className = "cs-profile";

        dialog.setAttribute(
            "aria-label",
            "Student borrowing profile"
        );

        const initials = student.name
            .split(/\s+/)
            .slice(0, 2)
            .map(word => word[0] || "")
            .join("")
            .toUpperCase();

        dialog.innerHTML = `
            <div class="cs-profile-header">

                <div class="cs-profile-avatar">
                    ${safe(initials)}
                </div>

                <div>
                    <h2>${safe(student.name)}</h2>

                    <div class="cs-profile-subtitle">
                        Student #${safe(student.id)}
                        &bull; ${safe(student.branch)}
                        &bull; ${safe(student.year)}
                    </div>

                    <div class="cs-profile-subtitle">
                        ${safe(student.email)}
                    </div>
                </div>

                <button type="button"
                        class="cs-profile-close"
                        aria-label="Close profile">
                    &times;
                </button>

            </div>

            <div class="cs-profile-content">
                Loading borrowing history...
            </div>

            <div class="cs-profile-footer">
                <button type="button"
                        class="btn btn-outline cs-footer-close">
                    Close Profile
                </button>
            </div>
        `;

        document.body.appendChild(dialog);

        dialog.querySelector(".cs-profile-close")
            .onclick = () => dialog.close();

        dialog.querySelector(".cs-footer-close")
            .onclick = () => dialog.close();

        dialog.addEventListener("close", () => dialog.remove());

        dialog.showModal();

        const content = dialog.querySelector(".cs-profile-content");

        try {

            const response = await window.apiCall(
                "/api/final/history?student_id=" +
                encodeURIComponent(student.id)
            );

            if (!response.success ||
                !Array.isArray(response.records)) {

                throw new Error(
                    response.message || "Could not load records"
                );
            }

            const records = response.records;

            const count = status => records.filter(
                r => r.Booking_Status === status
            ).length;

            const late = records.filter(r =>
                r.Booking_Status === "Returned" &&
                r.Actual_Return_Date &&
                r.Return_Date &&
                r.Actual_Return_Date.slice(0, 10) >
                r.Return_Date.slice(0, 10)
            ).length;

            const damaged = records.filter(r =>
                r.Booking_Status === "Returned" &&
                ["Minor damage", "Major damage",
                 "Missing components"].includes(
                    r.Return_Condition
                )
            ).length;

            const stats = [
                ["Total Requests", records.length, "#2563eb"],
                ["Active Loans", count("Approved"), "#7c3aed"],
                ["Successful Returns", count("Returned"), "#16a34a"],
                ["Pending Requests", count("Pending"), "#d97706"],
                ["Recorded Late Returns", late, "#ea580c"],
                ["Recorded Damaged Returns", damaged, "#dc2626"]
            ];

            content.innerHTML = `
                <div class="cs-profile-stats">
                    ${stats.map(([label, number, color]) => `
                        <div class="cs-profile-stat">
                            <strong style="color:${color}">
                                ${number}
                            </strong>
                            <span>${label}</span>
                        </div>
                    `).join("")}
                </div>

                <h3 style="margin:0 0 6px">
                    Borrowing History
                </h3>

                <p style="color:#64748b;font-size:13px;
                          margin-bottom:18px">
                    ${records.length} total booking records.
                    ${count("Rejected")} rejected requests.
                    Damage and late-return counts include
                    recorded information only.
                </p>

                ${records.length === 0 ? `
                    <div class="cs-profile-empty">
                        <h3>No borrowing history yet</h3>
                        <p>This student has not made any
                           resource requests.</p>
                    </div>
                ` : records.map(r => {

                    const [bg, fg] = statusColors(
                        r.Booking_Status
                    );

                    return `
                        <div class="cs-profile-record">

                            <div class="cs-record-top">
                                <span class="cs-record-id">
                                    BOOKING #${safe(r.Booking_ID)}
                                </span>

                                <span class="cs-record-status"
                                      style="background:${bg};
                                             color:${fg}">
                                    ${safe(r.Booking_Status)}
                                </span>
                            </div>

                            <div class="cs-record-title">
                                ${safe(r.Resource_Name)}
                            </div>

                            <div class="cs-record-details">

                                ${detail(
                                    "Booking Date",
                                    formatDate(r.Booking_Date)
                                )}

                                ${detail(
                                    "Expected Return",
                                    formatDate(r.Return_Date)
                                )}

                                ${detail(
                                    "Actual Return",
                                    r.Actual_Return_Date
                                    ? formatDate(r.Actual_Return_Date)
                                    : r.Booking_Status === "Returned"
                                      ? "Not recorded"
                                      : "Not returned"
                                )}

                                ${detail(
                                    "Resource Condition",
                                    r.Return_Condition ||
                                    "Not recorded"
                                )}

                            </div>

                            ${r.Rejection_Reason ? `
                                <div class="cs-profile-note"
                                     style="background:#fef2f2;
                                            color:#991b1b">
                                    <strong>Rejection reason:</strong>
                                    ${safe(r.Rejection_Reason)}
                                </div>
                            ` : ""}

                            ${r.Inspection_Remarks ? `
                                <div class="cs-profile-note">
                                    <strong>Inspection remarks:</strong>
                                    ${safe(r.Inspection_Remarks)}
                                </div>
                            ` : ""}

                            ${r.Return_Condition ===
                              "Awaiting inspection" ? `
                                <div class="cs-profile-note">
                                    Awaiting resource inspection.
                                    Use Return inspections in the
                                    admin dashboard.
                                </div>
                            ` : ""}

                        </div>
                    `;

                }).join("")}
            `;

        } catch (error) {

            content.innerHTML = `
                <div class="cs-profile-empty">
                    <h3>Unable to load borrowing history</h3>
                    <p>${safe(error.message)}</p>
                </div>
            `;
        }
    }

    function initialize() {

        const tbody = document.getElementById(
            "admin-students-tbody"
        );

        if (!tbody) return;

        // Intercept the old student-history popup.
        tbody.addEventListener("click", event => {

            const row = event.target.closest("tr");

            if (!row || row.cells.length < 5) return;

            const id = row.cells[0].textContent.match(/\d+/)?.[0];

            if (!id) return;

            event.stopImmediatePropagation();

            openProfile({
                id,
                name: row.cells[1].textContent.trim(),
                email: row.cells[2].textContent.trim(),
                branch: row.cells[3].textContent.trim(),
                year: row.cells[4].textContent.trim()
            });

        }, true);
    }

    if (document.readyState === "loading") {

        document.addEventListener(
            "DOMContentLoaded",
            initialize
        );

    } else {

        initialize();
    }

})();

// ========================================================
// CAMPUSSHARE - BORROWER HISTORY IN PENDING REQUESTS
// ========================================================

(() => {

    function initializeBookingHistory() {

        const tbody = document.getElementById(
            "admin-bookings-tbody"
        );

        if (!tbody) return;

        async function openBorrowerHistory(row, button) {

            const bookingId = row.cells[0]
                .textContent.match(/\d+/)?.[0];

            if (!bookingId) return;

            button.disabled = true;
            button.textContent = "Loading...";

            try {

                const data = await window.apiCall(
                    "/api/bookings"
                );

                if (!data.success) {
                    throw new Error("Could not load booking");
                }

                const booking = data.bookings.find(b =>
                    String(b.Booking_ID) === String(bookingId)
                );

                if (!booking) {
                    throw new Error("Booking not found");
                }

                if (booking.Borrower_Type === "Faculty") {
                    alert("This request belongs to a faculty member.");
                    return;
                }

                const students = await window.apiCall(
                    "/api/students"
                );

                if (!students.success) {
                    throw new Error("Could not load students");
                }

                const student = students.students.find(s =>
                    String(s.Student_ID) ===
                    String(booking.Student_ID)
                );

                if (!student) {
                    throw new Error("Student record not found");
                }

                if (typeof window.csOpenBorrowingProfile
                    !== "function") {

                    throw new Error(
                        "Borrowing profile module not available"
                    );
                }

                window.csOpenBorrowingProfile({
                    id: student.Student_ID,
                    name: student.Name,
                    email: student.Email,
                    branch: student.Branch,
                    year: "Year " + student.Year
                });

            } catch (error) {

                alert(error.message);

            } finally {

                button.disabled = false;
                button.textContent = "View History";
            }
        }

        function addHistoryButtons() {

            Array.from(tbody.rows).forEach(row => {

                if (row.cells.length < 2) return;

                if (row.querySelector(".cs-view-history")) {
                    return;
                }

                const status = row.querySelector(
                    ".status-badge"
                );

                if (!status ||
                    !/\bPending\b/i.test(status.textContent)) {

                    return;
                }

                const actions = row.cells[
                    row.cells.length - 1
                ];

                const button = document.createElement(
                    "button"
                );

                button.type = "button";

                button.className =
                    "btn btn-outline btn-sm cs-view-history";

                button.textContent = "View History";

                button.style.cssText = `
                    display:block;
                    margin-bottom:8px;
                    color:#2563eb;
                    border:1px solid #bfdbfe;
                    background:#eff6ff;
                    font-weight:600;
                    border-radius:7px;
                    padding:7px 12px;
                    cursor:pointer;
                `;

                button.onclick = event => {

                    event.stopPropagation();

                    openBorrowerHistory(row, button);
                };

                actions.prepend(button);
            });
        }

        const observer = new MutationObserver(
            addHistoryButtons
        );

        observer.observe(tbody, {
            childList: true
        });

        addHistoryButtons();
    }

    if (document.readyState === "loading") {

        document.addEventListener(
            "DOMContentLoaded",
            initializeBookingHistory
        );

    } else {

        initializeBookingHistory();
    }

})();
