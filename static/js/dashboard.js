
// ============================================================
// CampusShare - Student Dashboard Controller
// Complete replacement for static/js/dashboard.js
// ============================================================

let currentUser = null;
let currentCategoryId = "";
let searchDebounceTimer = null;
let myBookings = [];
let bookingFilter = "All";
let bookingBusy = false;
let historyBusy = false;
let resourceVersion = 0;

const $ = id => document.getElementById(id);

// ============================================================
// HELPER FUNCTIONS
// ============================================================

function getBasePath() {
    return window.location.pathname.includes("/CampusShare")
        ? "/CampusShare/"
        : "/";
}

function escapeHtml(value) {
    return String(value ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

function todayDate() {
    const d = new Date();

    return [
        d.getFullYear(),
        String(d.getMonth() + 1).padStart(2, "0"),
        String(d.getDate()).padStart(2, "0")
    ].join("-");
}

function showMessage(id, message, success = false) {

    const element = $(id);

    if (!element) return;

    element.className = success
        ? "alert alert-success"
        : "alert alert-error";

    element.textContent = message;
    element.style.display = "block";
}

function hideMessage(id) {

    const element = $(id);

    if (element) {
        element.style.display = "none";
    }
}

async function requestAPI(url, options) {

    if (typeof window.apiCall === "function") {
        return await window.apiCall(url, options);
    }

    const response = await fetch(url, options);

    if (!response.ok) {
        throw new Error("Server returned HTTP " + response.status);
    }

    return await response.json();
}

// ============================================================
// DASHBOARD INITIALIZATION
// ============================================================

document.addEventListener("DOMContentLoaded", async () => {

    const base = getBasePath();

    try {

        currentUser = JSON.parse(
            localStorage.getItem("campus_user") || "null"
        );

    } catch (error) {

        currentUser = null;
    }

    if (!currentUser) {

        window.location.href = base + "index.html";
        return;
    }

    const role = String(currentUser.role || "").toLowerCase();

    if (role === "admin") {

        window.location.href = base + "admin.html";
        return;
    }

    if (role === "faculty") {

        window.location.href = base + "faculty.html";
        return;
    }

    if (!currentUser.Student_ID) {

        alert("Invalid student session. Please log in again.");

        handleLogout();
        return;
    }

    if ($("user-name")) {
        $("user-name").textContent =
            currentUser.Name || "Student";
    }

    if ($("user-branch")) {
        $("user-branch").textContent =
            currentUser.Branch || "Student";
    }

    if ($("booking-return-date")) {

        $("booking-return-date").min = todayDate();

        $("booking-return-date").value = todayDate();
    }

    try {
        createDashboardWidgets();
    } catch (error) {
        console.error("Dashboard widget error:", error);
    }

    await Promise.allSettled([
        loadCategories(),
        loadMyBookings()
    ]);

    await loadResources();

    // Check booking approval updates every 5 seconds.

    setInterval(() => {

        if (!document.hidden && !bookingBusy) {
            loadMyBookings();
        }

    }, 5000);

    // Refresh resource availability every 15 seconds.

    setInterval(() => {

        if (
            !document.hidden &&
            !bookingBusy &&
            !document.querySelector(".modal-overlay.active") &&
            $("section-explore")?.style.display !== "none"
        ) {
            loadResources();
        }

    }, 15000);

    window.addEventListener("focus", () => {

        if (!bookingBusy) {
            loadMyBookings();
        }
    });
});

// ============================================================
// LOGOUT
// ============================================================

function handleLogout() {

    localStorage.removeItem("campus_user");

    window.location.href =
        getBasePath() + "index.html";
}

// ============================================================
// DASHBOARD TABS
// ============================================================

function switchDashboardTab(tab) {

    const explore = tab === "explore";

    $("tab-explore")?.classList.toggle(
        "active", explore
    );

    $("tab-my-bookings")?.classList.toggle(
        "active", !explore
    );

    if ($("section-explore")) {

        $("section-explore").style.display =
            explore ? "block" : "none";
    }

    if ($("section-my-bookings")) {

        $("section-my-bookings").style.display =
            explore ? "none" : "block";
    }

    if ($("recent-history-panel")) {

        $("recent-history-panel").style.display = "none";
    }

    if (explore) {

        loadResources();

    } else {

        loadMyBookings();
    }
}

// ============================================================
// LOAD CATEGORIES
// ============================================================

async function loadCategories() {

    try {

        const data = await requestAPI("/api/categories");

        if (!data.success) {

            throw new Error(
                data.message || "Could not load categories."
            );
        }

        const pills = $("category-pills");
        const select = $("res-category");

        if (pills) {

            pills.innerHTML = "";

            const all = document.createElement("button");

            all.className = "category-pill active";

            all.textContent = "All Categories";

            all.onclick = () => filterCategory("", all);

            pills.appendChild(all);
        }

        if (select) {

            select.innerHTML =
                '<option value="">Select Category</option>';
        }

        (data.categories || []).forEach(category => {

            if (pills) {

                const button = document.createElement("button");

                button.className = "category-pill";

                button.textContent = category.Category_Name;

                button.onclick = () => filterCategory(
                    category.Category_ID,
                    button
                );

                pills.appendChild(button);
            }

            if (select) {

                const option = document.createElement("option");

                option.value = category.Category_ID;

                option.textContent = category.Category_Name;

                select.appendChild(option);
            }
        });

    } catch (error) {

        console.error("Category error:", error);
    }
}

function filterCategory(categoryId, element) {

    currentCategoryId = categoryId;

    document.querySelectorAll(".category-pill")
        .forEach(button => {

            button.classList.remove("active");
        });

    if (element) {

        element.classList.add("active");
    }

    loadResources();
}

function handleSearch() {

    clearTimeout(searchDebounceTimer);

    searchDebounceTimer = setTimeout(
        loadResources,
        250
    );
}

// ============================================================
// LOAD AND DISPLAY RESOURCES
// ============================================================

async function loadResources() {

    if (!currentUser) return;

    const version = ++resourceVersion;

    const grid = $("resource-grid");
    const loading = $("resource-loading");
    const empty = $("resource-empty");

    if (!grid || !loading || !empty) {

        console.error("Missing resource dashboard elements.");
        return;
    }

    const search = $("search-input")?.value.trim() || "";

    const status = $("status-filter")?.value || "";

    const params = new URLSearchParams();

    if (search) {
        params.set("search", search);
    }

    if (status) {
        params.set("status", status);
    }

    if (currentCategoryId) {

        params.set("category_id", currentCategoryId);
    }

    loading.style.display = "block";

    loading.textContent = "Loading campus resources...";

    empty.style.display = "none";

    try {

        const data = await requestAPI(
            "/api/resources?" + params.toString()
        );

        if (version !== resourceVersion) return;

        if (!data.success) {

            throw new Error(
                data.message || "Could not retrieve resources."
            );
        }

        const resources = data.resources || [];

        grid.innerHTML = "";

        loading.style.display = "none";

        if (!resources.length) {

            grid.style.display = "none";
            empty.style.display = "block";

            return;
        }

        resources.forEach(resource => {

            const ownerType = String(
                resource.Owner_Type || "Student"
            ).toLowerCase();

            // Compare both owner ID and owner type.

            const isOwner =
                ownerType === "student" &&
                Number(resource.Owner_ID) ===
                Number(currentUser.Student_ID);

            const isAvailable =
                resource.Availability_Status === "Available";

            const existingBooking = myBookings.find(booking =>
                Number(booking.Resource_ID) ===
                Number(resource.Resource_ID) &&
                ["Pending", "Approved"].includes(
                    booking.Booking_Status
                )
            );

            const card = document.createElement("div");

            card.className = "resource-card";

            card.innerHTML = `

                <div class="card-header-bar">

                    <span class="category-tag">
                        ${escapeHtml(resource.Category_Name)}
                    </span>

                    <span class="status-badge status-${escapeHtml(
                        String(
                            resource.Availability_Status || ""
                        ).toLowerCase()
                    )}">
                        ● ${escapeHtml(
                            resource.Availability_Status
                        )}
                    </span>

                </div>

                <div class="card-body">

                    <h3 class="resource-title">

                        ${escapeHtml(resource.Resource_Name)}

                    </h3>

                    <p class="resource-desc">

                        ${escapeHtml(
                            resource.Description ||
                            "No description available."
                        )}

                    </p>

                    <div class="resource-owner">

                        Shared by:

                        <strong>
                            ${escapeHtml(resource.Owner_Name)}
                        </strong>

                    </div>

                    <div class="card-footer-actions"
                         style="gap:8px;flex-wrap:wrap;">
                    </div>

                </div>
            `;

            const actions = card.querySelector(
                ".card-footer-actions"
            );

            // Resource details button.

            const viewButton = document.createElement("button");

            viewButton.className = "btn btn-outline btn-sm";

            viewButton.textContent = "View Details";

            viewButton.onclick = () => {

                rememberResource(resource);

                alert(
                    resource.Resource_Name + "\n\n" +
                    (resource.Description || "No description") +
                    "\n\nShared by: " + resource.Owner_Name +
                    "\nStatus: " + resource.Availability_Status
                );
            };

            actions.appendChild(viewButton);

            // Book resource button.

            const bookButton = document.createElement("button");

            bookButton.className = "btn btn-primary btn-sm";

            if (isOwner) {

                bookButton.textContent = "Your Shared Item";

                bookButton.disabled = true;

            } else if (existingBooking) {

                bookButton.textContent =
                    existingBooking.Booking_Status === "Pending"
                        ? "Approval Pending"
                        : "Already Booked";

                bookButton.disabled = true;

            } else if (!isAvailable) {

                bookButton.textContent = "Unavailable";

                bookButton.disabled = true;

            } else {

                bookButton.textContent = "Book Resource";

                bookButton.onclick = () => {

                    rememberResource(resource);

                    openBookingModal(resource);
                };
            }

            if (bookButton.disabled) {

                bookButton.style.opacity = "0.6";

                bookButton.style.cursor = "not-allowed";
            }

            actions.appendChild(bookButton);

            grid.appendChild(card);
        });

        grid.style.display = "grid";

    } catch (error) {

        if (version !== resourceVersion) return;

        console.error("Resource loading error:", error);

        loading.style.display = "block";

        loading.textContent =
            "Unable to load resources: " + error.message;
    }
}

// ============================================================
// BOOKING MODAL
// ============================================================

function openBookingModal(resource) {

    $("modal-resource-id").value = resource.Resource_ID;

    $("modal-resource-title").textContent =
        "Book: " + resource.Resource_Name;

    $("modal-resource-desc").textContent =
        resource.Description || "No description provided.";

    $("modal-owner-name").textContent =
        resource.Owner_Name +
        (resource.Owner_Email
            ? " (" + resource.Owner_Email + ")"
            : "");

    $("booking-return-date").min = todayDate();

    $("booking-return-date").value = todayDate();

    hideMessage("modal-alert");

    $("booking-modal").classList.add("active");
}

function closeBookingModal() {

    if (bookingBusy) return;

    $("booking-modal")?.classList.remove("active");
}

// ============================================================
// SUBMIT RESOURCE BOOKING
// ============================================================

async function submitBookingRequest() {

    if (bookingBusy || !currentUser) return;

    const resourceId = $("modal-resource-id").value;

    const returnDate = $("booking-return-date").value;

    const button = $("confirm-booking-btn");

    if (!resourceId) {

        showMessage(
            "modal-alert",
            "Please select a resource."
        );

        return;
    }

    if (!returnDate || returnDate < todayDate()) {

        showMessage(
            "modal-alert",
            "Please select today or a future return date."
        );

        return;
    }

    bookingBusy = true;

    button.disabled = true;

    button.textContent = "Submitting Request...";

    try {

        const existing = await requestAPI(
            "/api/bookings?student_id=" +
            encodeURIComponent(currentUser.Student_ID) +
            "&borrower_type=Student"
        );

        if (!existing.success) {

            throw new Error(
                existing.message ||
                "Unable to verify your existing bookings."
            );
        }

        const duplicate = (existing.bookings || []).some(
            booking =>
                Number(booking.Resource_ID) === Number(resourceId) &&
                ["Pending", "Approved"].includes(
                    booking.Booking_Status
                )
        );

        if (duplicate) {

            throw new Error(
                "You already have an active request for this resource."
            );
        }

        const data = await requestAPI("/api/bookings", {

            method: "POST",

            headers: {
                "Content-Type": "application/json"
            },

            body: JSON.stringify({

                student_id: currentUser.Student_ID,

                borrower_type: "Student",

                resource_id: Number(resourceId),

                return_date: returnDate
            })
        });

        if (!data.success) {

            throw new Error(
                data.message || "Booking request failed."
            );
        }

        showMessage(
            "modal-alert",
            "Booking successful! Waiting for admin approval.",
            true
        );

        bookingFilter = "Pending";

        await new Promise(
            resolve => setTimeout(resolve, 1000)
        );

        $("booking-modal").classList.remove("active");

        await loadMyBookings();

        renderBookingHistory();

        switchDashboardTab("my-bookings");

    } catch (error) {

        console.error("Booking request error:", error);

        showMessage(
            "modal-alert",
            error.message
        );

    } finally {

        bookingBusy = false;

        button.disabled = false;

        button.textContent = "Submit Request";
    }
}

// ============================================================
// PERSONAL BORROWING HISTORY
// ============================================================

async function loadMyBookings() {

    if (!currentUser || historyBusy) return;

    historyBusy = true;

    try {

        const data = await requestAPI(
            "/api/bookings?student_id=" +
            encodeURIComponent(currentUser.Student_ID) +
            "&borrower_type=Student"
        );

        if (!data.success) {

            throw new Error(
                data.message || "Unable to load booking history."
            );
        }

        myBookings = (data.bookings || []).filter(booking => {

            const correctType =
                !booking.Borrower_Type ||
                String(booking.Borrower_Type).toLowerCase() ===
                    "student";

            const correctId =
                booking.Student_ID == null ||
                Number(booking.Student_ID) ===
                    Number(currentUser.Student_ID);

            return correctType && correctId;
        });

        renderBookingHistory();

        renderStudentStats();

    } catch (error) {

        console.error("Booking history error:", error);

        const tbody = $("my-bookings-table-body");

        if (tbody) {

            tbody.innerHTML = `
                <tr>
                    <td colspan="6"
                        style="padding:20px;color:#b91c1c;">
                        ${escapeHtml(error.message)}
                    </td>
                </tr>
            `;
        }

    } finally {

        historyBusy = false;
    }
}

function renderBookingHistory() {

    const tbody = $("my-bookings-table-body");

    if (!tbody) return;

    if ($("my-bookings-count")) {

        $("my-bookings-count").textContent =
            myBookings.length;
    }

    const filtered = myBookings.filter(booking =>

        bookingFilter === "All" ||

        booking.Booking_Status === bookingFilter
    );

    tbody.innerHTML = "";

    if ($("booking-filter-title")) {

        $("booking-filter-title").textContent =
            bookingFilter === "All"
                ? "All Booking Records (" + filtered.length + ")"
                : bookingFilter + " Bookings (" + filtered.length + ")";
    }

    document.querySelectorAll(".student-filter-button")
        .forEach(button => {

            const selected =
                button.dataset.status === bookingFilter;

            button.style.background =
                selected ? "#2563eb" : "#ffffff";

            button.style.color =
                selected ? "#ffffff" : "#334155";
        });

    if (!filtered.length) {

        tbody.innerHTML = `
            <tr>
                <td colspan="6"
                    style="text-align:center;padding:30px;color:#64748b;">

                    No matching booking records found.

                </td>
            </tr>
        `;

        return;
    }

    filtered.forEach(booking => {

        const row = document.createElement("tr");

        const status = String(
            booking.Booking_Status || "Pending"
        );

        row.innerHTML = `

            <td>
                <strong>
                    #${escapeHtml(booking.Booking_ID)}
                </strong>
            </td>

            <td>
                <strong>
                    ${escapeHtml(booking.Resource_Name)}
                </strong>
            </td>

            <td>
                <span class="category-tag">
                    ${escapeHtml(booking.Category_Name)}
                </span>
            </td>

            <td>
                ${escapeHtml(booking.Booking_Date)}
            </td>

            <td>
                ${escapeHtml(booking.Return_Date)}
            </td>

            <td>

                <span class="status-badge status-${escapeHtml(
                    status.toLowerCase()
                )}">

                    ● ${escapeHtml(status)}

                </span>

            </td>
        `;

        tbody.appendChild(row);
    });
}

// ============================================================
// CLICKABLE BOOKING STATS
// ============================================================

function filterBookings(status) {

    bookingFilter = status;

    switchDashboardTab("my-bookings");

    renderBookingHistory();

    renderStudentStats();
}

function renderStudentStats() {

    const container = $("student-statistics");

    if (!container) return;

    const items = [

        ["Total Bookings", "All", "📋", "#2563eb"],

        ["Pending Approval", "Pending", "⏳", "#d97706"],

        ["Approved", "Approved", "✅", "#16a34a"],

        ["Rejected", "Rejected", "❌", "#dc2626"],

        ["Returned", "Returned", "📦", "#64748b"]
    ];

    container.innerHTML = "";

    items.forEach(item => {

        const [label, status, emoji, color] = item;

        const count = status === "All"
            ? myBookings.length
            : myBookings.filter(booking =>
                booking.Booking_Status === status
            ).length;

        const button = document.createElement("button");

        button.type = "button";

        button.className = "stat-card";

        button.style.cssText = `
            cursor:pointer;
            text-align:left;
            width:100%;
            border-left:4px solid ${color};
        `;

        if (bookingFilter === status) {

            button.style.background = "#eff6ff";
        }

        button.innerHTML = `

            <div class="stat-icon">
                ${emoji}
            </div>

            <div>

                <div class="stat-number"
                     style="color:${color};">

                    ${count}

                </div>

                <div class="stat-label">
                    ${label}
                </div>

            </div>
        `;

        button.onclick = () => filterBookings(status);

        container.appendChild(button);
    });
}

// ============================================================
// RECENTLY VIEWED RESOURCES
// ============================================================

function historyKey() {

    return "campus_history_student_" +
        currentUser.Student_ID;
}

function readBrowsingHistory() {

    try {

        const history = JSON.parse(
            localStorage.getItem(historyKey()) || "[]"
        );

        return Array.isArray(history) ? history : [];

    } catch {

        return [];
    }
}

function rememberResource(resource) {

    if (!currentUser) return;

    try {

        let history = readBrowsingHistory();

        history = history.filter(item =>

            Number(item.Resource_ID) !==
            Number(resource.Resource_ID)
        );

        history.unshift({

            Resource_ID: resource.Resource_ID,

            Resource_Name: resource.Resource_Name,

            Category_Name: resource.Category_Name,

            viewedAt: new Date().toISOString()
        });

        localStorage.setItem(

            historyKey(),

            JSON.stringify(history.slice(0, 30))
        );

        renderBrowsingHistory();

    } catch (error) {

        console.error("Browsing history error:", error);
    }
}

function renderBrowsingHistory() {

    const container = $("recent-history-list");

    if (!container) return;

    const history = readBrowsingHistory();

    if (!history.length) {

        container.innerHTML = `

            <p style="padding:20px;color:#64748b;">

                Your recently viewed resources will appear here.

            </p>
        `;

        return;
    }

    container.innerHTML = history.map(item => `

        <div style="
            padding:15px;
            border-bottom:1px solid #e2e8f0;
        ">

            <strong>
                ${escapeHtml(item.Resource_Name)}
            </strong>

            <p style="font-size:13px;color:#64748b;">

                ${escapeHtml(item.Category_Name)}

            </p>

            <small style="color:#94a3b8;">

                ${escapeHtml(
                    new Date(item.viewedAt).toLocaleString()
                )}

            </small>

        </div>

    `).join("");
}

function toggleBrowsingHistory() {

    const panel = $("recent-history-panel");

    if (!panel) return;

    const visible = panel.style.display !== "none";

    panel.style.display = visible ? "none" : "block";

    if (!visible) {

        renderBrowsingHistory();

        panel.scrollIntoView({

            behavior: "smooth",
            block: "nearest"
        });
    }
}

function clearBrowsingHistory() {

    if (!confirm("Clear your recently viewed resources?")) {

        return;
    }

    localStorage.removeItem(historyKey());

    renderBrowsingHistory();
}

// ============================================================
// BUILD ADDITIONAL DASHBOARD UI
// ============================================================

function createDashboardWidgets() {

    const tabs = document.querySelector(".view-tabs");

    const bookings = $("section-my-bookings");

    if (!tabs || !bookings) return;

    if ($("student-statistics")) return;

    // Statistics cards.

    const stats = document.createElement("div");

    stats.id = "student-statistics";

    stats.className = "stats-grid";

    stats.style.marginBottom = "20px";

    tabs.before(stats);

    // Auto refresh information.

    const indicator = document.createElement("p");

    indicator.style.cssText = `
        color:#16a34a;
        font-size:12px;
        margin-bottom:15px;
    `;

    indicator.textContent =
        "● Automatic booking status updates enabled";

    stats.before(indicator);

    // Recently viewed button.

    const historyButton = document.createElement("button");

    historyButton.type = "button";

    historyButton.className = "btn btn-outline";

    historyButton.style.marginBottom = "20px";

    historyButton.textContent =
        "🕒 Recently Viewed Resources";

    historyButton.onclick = toggleBrowsingHistory;

    stats.after(historyButton);

    // Recently viewed panel.

    const historyPanel = document.createElement("div");

    historyPanel.id = "recent-history-panel";

    historyPanel.style.cssText = `
        display:none;
        background:#ffffff;
        border:1px solid #e2e8f0;
        border-radius:12px;
        padding:20px;
        margin-bottom:20px;
        scroll-margin-top:100px;
    `;

    historyPanel.innerHTML = `

        <div style="
            display:flex;
            align-items:center;
            justify-content:space-between;
            flex-wrap:wrap;
            gap:10px;
        ">

            <h3>Recently Viewed Resources</h3>

            <button class="btn btn-danger btn-sm"
                    onclick="clearBrowsingHistory()">

                Clear History

            </button>

        </div>

        <div id="recent-history-list"></div>

    `;

    historyButton.after(historyPanel);

    // Booking filter bar.

    const filters = document.createElement("div");

    filters.style.cssText = `
        display:flex;
        flex-wrap:wrap;
        gap:8px;
        margin-bottom:20px;
    `;

    ["All", "Pending", "Approved", "Rejected", "Returned"]
        .forEach(status => {

            const button = document.createElement("button");

            button.type = "button";

            button.className =
                "btn btn-outline btn-sm student-filter-button";

            button.dataset.status = status;

            button.textContent =
                status === "All" ? "All Bookings" : status;

            button.onclick = () => filterBookings(status);

            filters.appendChild(button);
        });

    const heading = document.createElement("h3");

    heading.id = "booking-filter-title";

    heading.style.marginBottom = "15px";

    heading.textContent = "All Booking Records";

    const table = bookings.querySelector(".table-container");

    if (table) {

        table.before(filters);

        table.before(heading);

    } else {

        bookings.prepend(heading);

        bookings.prepend(filters);
    }

    renderStudentStats();

    renderBrowsingHistory();
}

// ============================================================
// SHARE A NEW RESOURCE
// ============================================================

function openAddResourceModal() {

    $("add-resource-form")?.reset();

    hideMessage("add-res-alert");

    $("add-resource-modal")?.classList.add("active");
}

function closeAddResourceModal() {

    $("add-resource-modal")?.classList.remove("active");
}

async function submitNewResource(event) {

    event.preventDefault();

    const name = $("res-name").value.trim();

    const categoryId = $("res-category").value;

    const description = $("res-desc").value.trim();

    const button = $("add-res-btn");

    if (!name || !categoryId || !description) {

        showMessage(
            "add-res-alert",
            "Please complete all fields."
        );

        return;
    }

    button.disabled = true;

    button.textContent = "Adding Resource...";

    try {

        const data = await requestAPI("/api/resources", {

            method: "POST",

            headers: {
                "Content-Type": "application/json"
            },

            body: JSON.stringify({

                resource_name: name,

                category_id: categoryId,

                description: description,

                owner_id: currentUser.Student_ID,

                owner_type: "Student"
            })
        });

        if (!data.success) {

            throw new Error(
                data.message || "Unable to add resource."
            );
        }

        showMessage(

            "add-res-alert",

            "Resource successfully added to CampusShare!",

            true
        );

        await new Promise(
            resolve => setTimeout(resolve, 800)
        );

        closeAddResourceModal();

        await loadResources();

    } catch (error) {

        showMessage(
            "add-res-alert",
            error.message
        );

    } finally {

        button.disabled = false;

        button.textContent = "Add to Inventory";
    }
}

// ============================================================

// ============================================================
// CAMPUSSHARE - DIRECT RESOURCE RETURN SYSTEM
// ============================================================

(() => {

    let returnBusy = false;

    // Return resource directly

    async function returnResource(bookingId) {

        if (returnBusy) return;

        const booking = myBookings.find(item =>
            Number(item.Booking_ID) === Number(bookingId)
        );

        if (!booking) {
            alert("Booking not found.");
            return;
        }

        if (booking.Booking_Status !== "Approved") {
            alert("Only approved bookings can be returned.");
            return;
        }

        const confirmed = confirm(
            "Are you sure you want to return " +
            booking.Resource_Name + "?"
        );

        if (!confirmed) return;

        returnBusy = true;

        renderReturnActions();

        try {

            const data = await requestAPI(
                "/api/bookings/status",
                {
                    method: "POST",

                    headers: {
                        "Content-Type": "application/json"
                    },

                    body: JSON.stringify({
                        booking_id: Number(bookingId),
                        status: "Returned"
                    })
                }
            );

            if (!data.success) {

                throw new Error(
                    data.message ||
                    data.error ||
                    "Unable to return resource."
                );
            }

            booking.Booking_Status = "Returned";

            bookingFilter = "All";

            renderBookingHistory();

            renderStudentStats();

            await loadMyBookings();

            await loadResources();

            alert(
                "Resource returned successfully!\n\n" +
                "The resource is now available for other students."
            );

        } catch (error) {

            console.error("Return error:", error);

            alert(error.message);

        } finally {

            returnBusy = false;

            renderReturnActions();
        }
    }

    // Add return buttons to booking history

    function renderReturnActions() {

        const tbody = document.getElementById(
            "my-bookings-table-body"
        );

        if (!tbody) return;

        const table = tbody.closest("table");

        if (!table) return;

        const header = table.querySelector("thead tr");

        if (
            header &&
            !header.querySelector(".student-action-header")
        ) {

            const th = document.createElement("th");

            th.className = "student-action-header";

            th.textContent = "Actions";

            header.appendChild(th);
        }

        const filtered = myBookings.filter(booking =>

            bookingFilter === "All" ||

            booking.Booking_Status === bookingFilter
        );

        tbody.querySelectorAll("tr").forEach((row, index) => {

            const empty = row.querySelector("td[colspan]");

            if (empty) {

                empty.colSpan = 7;

                return;
            }

            const booking = filtered[index];

            if (!booking) return;

            let cell = row.querySelector(
                ".student-return-action"
            );

            if (!cell) {

                cell = document.createElement("td");

                cell.className = "student-return-action";

                row.appendChild(cell);
            }

            cell.innerHTML = "";

            cell.style.color = "";

            cell.style.fontSize = "13px";

            if (booking.Booking_Status === "Approved") {

                const button = document.createElement("button");

                button.type = "button";

                button.className =
                    "btn btn-success btn-sm";

                button.textContent = returnBusy
                    ? "Please wait..."
                    : "Return Resource";

                button.disabled = returnBusy;

                button.style.cssText = `
                    background:#16a34a;
                    color:white;
                    border:none;
                    padding:9px 14px;
                    border-radius:7px;
                    cursor:pointer;
                    white-space:nowrap;
                `;

                button.onclick = () => {

                    returnResource(booking.Booking_ID);
                };

                cell.appendChild(button);

            } else if (
                booking.Booking_Status === "Returned"
            ) {

                cell.textContent = "✓ Returned Successfully";

                cell.style.color = "#16a34a";

            } else if (
                booking.Booking_Status === "Pending"
            ) {

                cell.textContent = "Awaiting Approval";

                cell.style.color = "#d97706";

            } else if (
                booking.Booking_Status === "Rejected"
            ) {

                cell.textContent = "Booking Rejected";

                cell.style.color = "#dc2626";

            } else {

                cell.textContent = "—";
            }
        });
    }

    // Preserve return buttons during dashboard refresh

    const originalRender = renderBookingHistory;

    renderBookingHistory = function (...args) {

        originalRender.apply(this, args);

        renderReturnActions();
    };

    document.addEventListener("DOMContentLoaded", () => {

        renderReturnActions();
    });

})();

// ============================================================
// CAMPUSSHARE - ADVANCED RESOURCE FILTERING AND SORTING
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
        "Arduino": /\b(arduino)\b/i,
        "Raspberry Pi": /\braspberry pi\b/i,
        "Sensors": /\b(sensor|sensors)\b/i,
        "Lab Equipment": /\b(multimeter|oscilloscope|breadboard|microscope)\b/i,
        "Sports Equipment": /\b(football|basketball|cricket|badminton|racket|volleyball)\b/i,
        "Networking": /\b(router|switch|ethernet|networking)\b/i,
        "Engineering Tools": /\b(caliper|screwdriver|toolkit|soldering|wrench)\b/i,
        "Study Rooms": /\b(study room|meeting room|seminar room)\b/i,
        "Monitors": /\b(monitor|monitors|display)\b/i,
        "Tablets": /\b(tablet|tablets|ipad)\b/i,
        "Tripods": /\b(tripod|tripods)\b/i,
        "Art Supplies": /\b(paint|painting|brush|canvas|sketch)\b/i
    };

    let observer = null;
    let updating = false;

    const get = id => document.getElementById(id);

    // ========================================================
    // CREATE FILTER CONTROLS
    // ========================================================

    function createAdvancedFilters() {

        const searchBar = document.querySelector(
            ".search-filter-bar"
        );

        const grid = get("resource-grid");

        if (!searchBar || !grid) return;

        if (get("advanced-resource-filters")) return;

        const container = document.createElement("div");

        container.id = "advanced-resource-filters";

        container.style.cssText = `
            display:flex;
            flex-wrap:wrap;
            align-items:flex-end;
            gap:12px;
            margin:16px 0;
        `;

        container.innerHTML = `

            <div style="flex:1;min-width:160px;">

                <label style="
                    display:block;
                    font-size:13px;
                    font-weight:600;
                    margin-bottom:6px;
                ">
                    Item Type
                </label>

                <select
                    id="resource-type-filter"
                    class="form-control"
                    style="width:100%;"
                >
                    <option value="">All Item Types</option>
                </select>

            </div>

            <div style="flex:1;min-width:160px;">

                <label style="
                    display:block;
                    font-size:13px;
                    font-weight:600;
                    margin-bottom:6px;
                ">
                    Sort By
                </label>

                <select
                    id="resource-sort-filter"
                    class="form-control"
                    style="width:100%;"
                >

                    <option value="default">
                        Default Order
                    </option>

                    <option value="az">
                        Name: A-Z
                    </option>

                    <option value="za">
                        Name: Z-A
                    </option>

                    <option value="newest">
                        Newest Added
                    </option>

                    <option value="oldest">
                        Oldest Added
                    </option>

                    <option value="available">
                        Available First
                    </option>

                </select>

            </div>

            <button
                type="button"
                id="clear-resource-filters"
                class="btn btn-outline"
            >
                Clear Filters
            </button>
        `;

        searchBar.after(container);

        const typeSelect = get("resource-type-filter");

        Object.keys(itemTypes)
            .sort()
            .forEach(type => {

                const option =
                    document.createElement("option");

                option.value = type;

                option.textContent = type;

                typeSelect.appendChild(option);
            });

        const other = document.createElement("option");

        other.value = "Other";

        other.textContent = "Other Resources";

        typeSelect.appendChild(other);

        // Resource result count

        const count = document.createElement("div");

        count.id = "advanced-resource-count";

        count.style.cssText = `
            color:#64748b;
            font-size:14px;
            font-weight:500;
            margin:12px 0;
        `;

        grid.before(count);

        // Empty filter result

        const empty = document.createElement("div");

        empty.id = "advanced-resource-empty";

        empty.style.cssText = `
            display:none;
            text-align:center;
            padding:40px 20px;
            color:#64748b;
        `;

        empty.innerHTML = `
            <h3>No matching resources</h3>
            <p>Try another item type or clear your filters.</p>
        `;

        grid.after(empty);

        typeSelect.addEventListener(
            "change",
            applyAdvancedFilters
        );

        get("resource-sort-filter").addEventListener(
            "change",
            applyAdvancedFilters
        );

        get("clear-resource-filters").addEventListener(
            "click",
            clearAdvancedFilters
        );

        const search = get("search-input");

        if (search) {

            search.placeholder =
                "Search printers, guitars, laptops, books...";
        }

        // Reapply filters whenever resources reload.

        observer = new MutationObserver(() => {

            if (!updating) {

                applyAdvancedFilters();
            }
        });

        observer.observe(grid, {
            childList: true
        });

        applyAdvancedFilters();
    }

    // ========================================================
    // READ RESOURCE INFORMATION
    // ========================================================

    function getResourceName(card) {

        const title = card.querySelector(
            ".resource-name, .resource-title, " +
            ".card-title, h2, h3, h4"
        );

        return title
            ? title.textContent.trim()
            : card.textContent.trim();
    }

    function getResourceId(card) {

        if (card.dataset.resourceId) {

            return Number(card.dataset.resourceId);
        }

        const button = card.querySelector(
            '[onclick*="openBookingModal"]'
        );

        if (button) {

            const match = button
                .getAttribute("onclick")
                .match(/openBookingModal\(\s*['"]?(\d+)/);

            if (match) {

                return Number(match[1]);
            }
        }

        return null;
    }

    function isAvailable(card) {

        const badge = card.querySelector(
            ".status-badge, .resource-status"
        );

        const text = badge
            ? badge.textContent.trim()
            : card.textContent;

        return /\bavailable\b/i.test(text)
            && !/\bunavailable\b/i.test(text);
    }

    // ========================================================
    // FILTER AND SORT RESOURCE CARDS
    // ========================================================

    function applyAdvancedFilters() {

        const grid = get("resource-grid");

        const typeSelect = get("resource-type-filter");

        const sortSelect = get("resource-sort-filter");

        if (!grid || !typeSelect || !sortSelect) return;

        if (updating) return;

        updating = true;

        if (observer) observer.disconnect();

        try {

            const selectedType = typeSelect.value;

            const sort = sortSelect.value;

            const cards = Array.from(grid.children);

            let visibleCount = 0;

            cards.forEach((card, index) => {

                if (!card.dataset.originalOrder) {

                    card.dataset.originalOrder =
                        String(index + 1);
                }

                const name = getResourceName(card);

                let matches = true;

                if (selectedType === "Other") {

                    matches = !Object.values(itemTypes)
                        .some(pattern => pattern.test(name));

                } else if (selectedType) {

                    matches = itemTypes[selectedType]
                        .test(name);
                }

                card.style.display = matches ? "" : "none";

                if (matches) visibleCount++;
            });

            // Sort visible and hidden cards together.

            cards.sort((a, b) => {

                const nameA = getResourceName(a);

                const nameB = getResourceName(b);

                const idA = getResourceId(a);

                const idB = getResourceId(b);

                switch (sort) {

                    case "az":

                        return nameA.localeCompare(nameB);

                    case "za":

                        return nameB.localeCompare(nameA);

                    case "newest":

                        if (idA !== null && idB !== null) {
                            return idB - idA;
                        }

                        return 0;

                    case "oldest":

                        if (idA !== null && idB !== null) {
                            return idA - idB;
                        }

                        return 0;

                    case "available":

                        return Number(isAvailable(b)) -
                               Number(isAvailable(a));

                    default:

                        return Number(a.dataset.originalOrder) -
                               Number(b.dataset.originalOrder);
                }
            });

            cards.forEach(card => grid.appendChild(card));

            const count = get("advanced-resource-count");

            if (count) {

                count.textContent =

                    "Showing " + visibleCount +

                    " of " + cards.length +

                    " matching resources";
            }

            const empty = get("advanced-resource-empty");

            if (empty) {

                empty.style.display =

                    cards.length > 0 && visibleCount === 0

                        ? "block"

                        : "none";
            }

        } finally {

            updating = false;

            if (observer) {

                observer.observe(grid, {
                    childList: true
                });
            }
        }
    }

    // ========================================================
    // CLEAR ALL FILTERS
    // ========================================================

    function clearAdvancedFilters() {

        get("resource-type-filter").value = "";

        get("resource-sort-filter").value = "default";

        if (get("search-input")) {

            get("search-input").value = "";
        }

        if (get("status-filter")) {

            get("status-filter").value = "";
        }

        const allCategories = document.querySelector(
            "#category-pills .category-pill"
        );

        if (allCategories) {

            allCategories.click();

        } else {

            loadResources();
        }

        applyAdvancedFilters();
    }

    // ========================================================
    // INITIALIZE
    // ========================================================

    if (document.readyState === "loading") {

        document.addEventListener(
            "DOMContentLoaded",
            createAdvancedFilters
        );

    } else {

        createAdvancedFilters();
    }

})();

// FINAL CAMPUS UPGRADE
(()=>{document.addEventListener('DOMContentLoaded',()=>{const section=document.getElementById('section-my-bookings');if(!section)return;const b=document.createElement('button');b.type='button';b.className='btn btn-outline';b.textContent='Return details & rejection reasons';b.onclick=async()=>{const u=JSON.parse(localStorage.getItem('campus_user')||'null');if(!u)return;const r=await window.apiCall('/api/final/history?student_id='+encodeURIComponent(u.Student_ID));if(!r.success)return alert(r.message);const d=document.createElement('dialog');d.style.cssText='width:min(750px,90vw);max-height:80vh;overflow:auto;padding:20px';const close=document.createElement('button');close.textContent='Close';close.onclick=()=>d.close();d.append(close);for(const x of r.records){const p=document.createElement('p');p.textContent=`#${x.Booking_ID} ${x.Resource_Name}: ${x.Booking_Status} | Reason: ${x.Rejection_Reason||'â€”'} | Actual return: ${x.Actual_Return_Date||'Unknown'} | Condition: ${x.Return_Condition||'Not recorded'}`;d.append(p);}document.body.append(d);d.addEventListener('close',()=>d.remove());d.showModal();};section.prepend(b);});})();
