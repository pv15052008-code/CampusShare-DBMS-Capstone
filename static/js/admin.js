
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
