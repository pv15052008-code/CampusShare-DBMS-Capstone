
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
