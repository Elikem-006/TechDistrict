(() => {
    "use strict";

    const CONFIG = window.TECHDISTRICT_SUPABASE;
    const BUCKET = CONFIG?.storageBucket || "product-images";
    const MAX_FILE_SIZE = 5 * 1024 * 1024;
    const MAX_IMAGES = 5;
    const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp"];
    const DEFAULT_LOW_STOCK_THRESHOLD = 3;

    const $ = (id) => document.getElementById(id);

    const state = {
        supabase: null,
        user: null,
        products: [],
        orders: [],
        archivedOrders: [],
        activeOrderId: null,
        editingId: null,
        images: [],
        originalImages: [],
        newFiles: [],
        previewUrls: new Map(),
        deleteId: null,
        loading: false,
        saving: false,
        deleting: false,
        savingOrder: false,
        archivingOrders: false,
        restoringOrder: false,
        activeOrdersView: "active",
        adminRealtimeChannel: null,
        lowStockThreshold: DEFAULT_LOW_STOCK_THRESHOLD
    };

    const escapeHTML = (value) =>
        String(value ?? "").replace(/[&<>"']/g, (char) => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;"
        })[char]);

    const money = (value) =>
        `GH₵ ${Number(value || 0).toLocaleString("en-GH", {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2
        })}`;

    function showAlert(id, message) {
        const element = $(id);
        if (!element) return;
        element.textContent = message;
        element.hidden = !message;
    }

    function readableError(error, fallback) {
        const message = String(error?.message || "").toLowerCase();
        if (message.includes("account is not authorized")) {
            return "This account isn't authorized to manage the catalogue.";
        }
        if (/invalid login credentials|invalid credentials|email not confirmed/.test(message)) {
            return "Those sign-in details didn't match an authorized account. Check them and try again.";
        }
        if (/network|fetch|timeout|timed out|offline/.test(message)) {
            return "Connection problem. Check your internet connection and try again.";
        }
        if (/permission|row-level|unauthorized|forbidden/.test(message)) {
            return "You don't have permission to complete that action. Contact an authorized administrator.";
        }
        return fallback;
    }

    let feedbackTimer = null;

    function showFeedback(message, type = "success") {
        const element = $("admin-feedback");
        if (!element) return;
        clearTimeout(feedbackTimer);
        element.textContent = message;
        element.classList.toggle("is-error", type === "error");
        element.setAttribute("role", type === "error" ? "alert" : "status");
        element.hidden = false;
        feedbackTimer = window.setTimeout(() => {
            element.hidden = true;
            element.textContent = "";
        }, type === "error" ? 2500 : 2000);
    }

    function setButtonLoading(button, loading, text) {
        if (!button) return;
        button.disabled = loading;
        if (loading) {
            button.dataset.originalText = button.textContent;
            button.textContent = text || "Please wait...";
        } else if (button.dataset.originalText) {
            button.textContent = button.dataset.originalText;
            delete button.dataset.originalText;
        }
    }

    function setView(authenticated) {
        $("auth-view").hidden = authenticated;
        $("dashboard-view").hidden = !authenticated;
    }

    function getImageUrl(path) {
        if (!path) return "";
        if (/^https?:\/\//i.test(path) || path.startsWith("data:")) return path;
        if (path.startsWith("/")) return path;
        return `../${path}`;
    }

    function productImages(product) {
        const images = Array.isArray(product.images) ? product.images : [];
        const all = [...images];

        if (product.image && !all.includes(product.image)) {
            all.unshift(product.image);
        }

        return all.filter(Boolean);
    }

    function getStockStatus(product) {
        if (!product.is_available) return "hidden";
        if (Number(product.stock_quantity) > 0) return "available";

        const soldOutDate = product.out_of_stock_since
            ? new Date(product.out_of_stock_since)
            : null;

        if (!soldOutDate || Number.isNaN(soldOutDate.getTime())) {
            return "sold-out";
        }

        const days = (Date.now() - soldOutDate.getTime()) / 86400000;
        return days <= 5 ? "sold-out" : "expired";
    }

    function statusLabel(status) {
        return ({
            available: "Available",
            "sold-out": "Sold out",
            expired: "Expired",
            hidden: "Hidden"
        })[status] || status;
    }

    function stockLabel(product) {
        const quantity = Math.max(0, Number(product.stock_quantity) || 0);
        if (quantity === 0) return "Out of stock";
        return quantity <= state.lowStockThreshold
            ? `${quantity} left in stock`
            : `${quantity} in stock`;
    }

    async function loadStorefrontSettings() {
        try {
            const { data, error } = await state.supabase
                .from("storefront_settings")
                .select("low_stock_threshold")
                .eq("id", 1)
                .maybeSingle();
            if (error) throw error;
            state.lowStockThreshold = Number.isInteger(Number(data?.low_stock_threshold))
                ? Number(data.low_stock_threshold)
                : DEFAULT_LOW_STOCK_THRESHOLD;
            $("low-stock-threshold").value = state.lowStockThreshold;
            showAlert("threshold-error", "");
            renderProducts();
        } catch (error) {
            state.lowStockThreshold = DEFAULT_LOW_STOCK_THRESHOLD;
            $("low-stock-threshold").value = state.lowStockThreshold;
            showAlert("threshold-error", "Shared inventory settings could not be loaded. Apply the approved Phase 6 migration and retry.");
            console.warn("[TechDistrict admin] Storefront settings unavailable", error);
        }
    }

    async function saveStorefrontSettings(event) {
        const value = Number(event.target.value);
        if (!Number.isInteger(value) || value < 0 || value > 9999) {
            event.target.value = state.lowStockThreshold;
            return;
        }

        const previous = state.lowStockThreshold;
        const input = event.target;
        input.disabled = true;
        showAlert("threshold-error", "");
        try {
            const { error } = await state.supabase
                .from("storefront_settings")
                .update({ low_stock_threshold: value, updated_at: new Date().toISOString() })
                .eq("id", 1);
            if (error) throw error;
            state.lowStockThreshold = value;
            renderProducts();
            showFeedback("Shared low-stock threshold saved.");
        } catch (error) {
            state.lowStockThreshold = previous;
            input.value = previous;
            showAlert("threshold-error", readableError(error, "The shared low-stock threshold could not be saved. Please try again."));
        } finally {
            input.disabled = false;
        }
    }

    async function checkAdmin(user) {
        const { data, error } = await state.supabase
            .from("admin_users")
            .select("user_id")
            .eq("user_id", user.id)
            .maybeSingle();

        if (error) throw error;
        return Boolean(data);
    }

    async function handleLogin(event) {
        event.preventDefault();
        showAlert("auth-error", "");

        const email = $("login-email").value.trim();
        const password = $("login-password").value;
        const button = $("login-submit");

        if (!email || !password) {
            showAlert("auth-error", "Enter your email and password.");
            return;
        }

        setButtonLoading(button, true, "Signing in...");

        try {
            const { data, error } = await state.supabase.auth.signInWithPassword({
                email,
                password
            });

            if (error) throw error;

            const authorized = await checkAdmin(data.user);

            if (!authorized) {
                await state.supabase.auth.signOut();
                throw new Error("This account is not authorized to access the admin dashboard.");
            }

            state.user = data.user;
            $("login-password").value = "";
            await openDashboard();
        } catch (error) {
            showAlert("auth-error", readableError(error, "We couldn't sign you in. Check your details and try again."));
        } finally {
            setButtonLoading(button, false);
        }
    }

    async function handleLogout() {
        if (state.adminRealtimeChannel) {
            await state.supabase.removeChannel(state.adminRealtimeChannel);
            state.adminRealtimeChannel = null;
        }
        await state.supabase.auth.signOut();
        state.user = null;
        state.products = [];
        setView(false);
    }

    async function openDashboard() {
        setView(true);
        $("admin-email").textContent = state.user?.email || "";
        subscribeAdminRealtime();
        await Promise.all([loadProducts(), loadOrders(), loadStorefrontSettings()]);
    }

    function subscribeAdminRealtime() {
        if (state.adminRealtimeChannel || !state.supabase?.channel) return;
        state.adminRealtimeChannel = state.supabase.channel("techdistrict-admin-dashboard")
            .on("postgres_changes", { event: "*", schema: "public", table: "products" }, loadProducts)
            .on("postgres_changes", { event: "*", schema: "public", table: "orders" }, loadOrders)
            .on("postgres_changes", { event: "*", schema: "public", table: "storefront_settings" }, loadStorefrontSettings)
            .subscribe();
    }

    const ORDER_STATUS_LABELS = {
        pending: "Pending",
        confirmed: "Confirmed",
        processing: "Processing",
        ready_for_delivery: "Ready for delivery",
        ready_for_collection: "Ready for pickup",
        completed: "Completed",
        cancelled: "Cancelled"
    };

    const PAYMENT_STATUS_LABELS = {
        unpaid: "Unpaid",
        pending_payment: "Pending payment",
        paid: "Paid",
        failed: "Failed",
        refunded: "Refunded"
    };

    function orderDate(value) {
        const date = new Date(value);
        return Number.isNaN(date.getTime()) ? "Date unavailable" : date.toLocaleString();
    }

    function orderStatusLabel(value) {
        return ORDER_STATUS_LABELS[value] || value;
    }

    function paymentStatusLabel(value) {
        return PAYMENT_STATUS_LABELS[value] || value;
    }

    async function loadOrders() {
        const wrap = $("admin-orders-wrap");
        wrap.setAttribute("aria-busy", "true");
        wrap.innerHTML = '<p class="admin-loading" role="status">Loading orders…</p>';

        try {
            const fetchOrders = async archived => {
                const pageSize = 500;
                const allOrders = [];
                for (let start = 0; ; start += pageSize) {
                    let query = state.supabase.from("orders").select("*, order_items(*)")
                        .order("created_at", { ascending: false }).range(start, start + pageSize - 1);
                    query = archived ? query.not("archived_at", "is", null) : query.is("archived_at", null);
                    const { data, error } = await query;
                    if (error) throw error;
                    allOrders.push(...(data || []));
                    if (!data || data.length < pageSize) break;
                }
                return allOrders;
            };
            const [activeOrders, archivedOrders] = await Promise.all([fetchOrders(false), fetchOrders(true)]);
            state.orders = activeOrders;
            state.archivedOrders = archivedOrders;
            wrap.setAttribute("aria-busy", "false");
            updateOrderStats();
            renderOrders();
            renderArchivedOrders();
        } catch (error) {
            console.error("[TechDistrict admin] Order loading failed", error);
            wrap.setAttribute("aria-busy", "false");
            wrap.innerHTML = `<p class="admin-loading" role="alert">Could not load orders. ${escapeHTML(readableError(error, "Apply the approved order-management migration, then retry."))}</p><button type="button" class="btn btn-small" data-retry-orders>Retry</button>`;
            $("archived-orders-wrap").setAttribute("aria-busy", "false");
            $("archived-orders-wrap").innerHTML = `<p class="admin-loading" role="alert">Archived orders could not be loaded. ${escapeHTML(readableError(error, "Check your connection and retry."))}</p>`;
        }
    }

    function updateOrderStats() {
        const orders = state.orders;
        $("order-stat-total").textContent = orders.length;
        $("order-stat-pending").textContent = orders.filter(order => order.order_status === "pending").length;
        $("order-stat-confirmed").textContent = orders.filter(order => order.order_status === "confirmed").length;
        $("order-stat-completed").textContent = orders.filter(order => order.order_status === "completed").length;
        $("order-stat-cancelled").textContent = orders.filter(order => order.order_status === "cancelled").length;
        $("order-stat-unpaid").textContent = orders.filter(order => order.payment_status === "unpaid").length;
        $("order-stat-paid").textContent = orders.filter(order => order.payment_status === "paid").length;
    }

    function orderIsOverdue(order) {
        return order.fulfilment_method === "collection" &&
            order.collection_deadline &&
            !["completed", "cancelled"].includes(order.order_status) &&
            new Date(order.collection_deadline).getTime() < Date.now();
    }

    function renderOrders() {
        const query = $("order-search").value.trim().toLowerCase();
        const orderStatus = $("order-status-filter").value;
        const paymentStatus = $("order-payment-filter").value;
        const fulfilment = $("order-fulfilment-filter").value;
        const orders = state.orders.filter(order => {
            const searchable = [order.order_number, order.customer_name, order.customer_phone].join(" ").toLowerCase();
            return (!query || searchable.includes(query)) &&
                (orderStatus === "all" || order.order_status === orderStatus) &&
                (paymentStatus === "all" || order.payment_status === paymentStatus) &&
                (fulfilment === "all" || order.fulfilment_method === fulfilment);
        });

        $("orders-count").textContent = `${orders.length} ${orders.length === 1 ? "order" : "orders"}`;
        const wrap = $("admin-orders-wrap");
        const eligibleCount = state.orders.filter(order => ["completed", "cancelled"].includes(order.order_status)).length;
        $("archive-eligible-btn").disabled = eligibleCount === 0 || state.archivingOrders;
        $("archive-eligible-btn").textContent = eligibleCount
            ? `Archive completed and cancelled (${eligibleCount})`
            : "Archive completed and cancelled";
        wrap.setAttribute("aria-busy", "false");
        if (!orders.length) {
            wrap.innerHTML = '<p class="admin-loading">No orders match these filters.</p>';
            return;
        }
        wrap.innerHTML = orders.map(order => {
            const overdue = orderIsOverdue(order);
            const itemCount = (order.order_items || []).reduce((sum, item) => sum + Number(item.quantity || 0), 0);
            return `
                <article class="order-card">
                    <div class="order-card-head">
                        <strong>${escapeHTML(order.order_number)}</strong>
                        <span class="order-status-pill ${order.order_status === "cancelled" ? "is-cancelled" : ""}">${escapeHTML(orderStatusLabel(order.order_status))}</span>
                    </div>
                    <div class="order-card-meta">
                        <span>${escapeHTML(order.customer_name)} · ${escapeHTML(order.customer_phone)}</span>
                        <span>${escapeHTML(order.fulfilment_method === "collection" ? "Pickup" : "Delivery")}</span>
                    </div>
                    <div class="order-card-foot">
                        <span>${escapeHTML(orderDate(order.created_at))} · ${itemCount} ${itemCount === 1 ? "item" : "items"}</span>
                        <strong>${money(order.total_amount)}</strong>
                    </div>
                    <div class="order-card-foot">
                        <span class="order-status-pill">${escapeHTML(paymentStatusLabel(order.payment_status))}</span>
                        ${overdue ? '<span class="order-status-pill is-overdue">Pickup overdue</span>' : ""}
                        <button type="button" class="btn btn-ghost btn-small" data-view-order="${Number(order.id)}">View details</button>
                    </div>
                </article>`;
        }).join("");
    }

    function renderArchivedOrders() {
        const wrap = $("archived-orders-wrap");
        if (!wrap) return;
        const query = $("archived-order-search").value.trim().toLowerCase();
        const orders = state.archivedOrders.filter(order =>
            [order.order_number, order.customer_name, order.customer_phone].join(" ").toLowerCase().includes(query)
        );
        $("archived-orders-count").textContent = String(state.archivedOrders.length);
        if (state.activeOrdersView === "archived") {
            $("orders-count").textContent = `${orders.length} ${orders.length === 1 ? "order" : "orders"}`;
        }
        wrap.setAttribute("aria-busy", "false");
        if (!orders.length) {
            wrap.innerHTML = query
                ? '<p class="admin-loading">No archived orders match this search.</p>'
                : '<p class="admin-loading">There are no archived orders.</p>';
            return;
        }
        wrap.innerHTML = orders.map(order => {
            const itemCount = (order.order_items || []).reduce((sum, item) => sum + Number(item.quantity || 0), 0);
            return `<article class="order-card">
                <div class="order-card-head"><strong>${escapeHTML(order.order_number)}</strong>
                    <span class="order-status-pill">${escapeHTML(orderStatusLabel(order.order_status))}</span></div>
                <div class="order-card-meta"><span>${escapeHTML(order.customer_name)} · ${escapeHTML(order.customer_phone)}</span>
                    <span>${escapeHTML(order.fulfilment_method === "collection" ? "Pickup" : "Delivery")}</span></div>
                <div class="order-card-foot"><span>${escapeHTML(orderDate(order.created_at))} · ${itemCount} ${itemCount === 1 ? "item" : "items"}</span>
                    <strong>${money(order.total_amount)}</strong></div>
                <div class="order-card-foot"><span class="order-status-pill">${escapeHTML(paymentStatusLabel(order.payment_status))}</span>
                    <button type="button" class="btn btn-ghost btn-small" data-view-order="${Number(order.id)}">View details</button>
                    <button type="button" class="btn btn-small" data-restore-order="${Number(order.id)}">Restore to active</button></div>
            </article>`;
        }).join("");
    }

    function setOrdersView(view) {
        state.activeOrdersView = view;
        const active = view === "active";
        $("active-orders-view").setAttribute("aria-pressed", String(active));
        $("archived-orders-view").setAttribute("aria-pressed", String(!active));
        $("active-orders-view").classList.toggle("btn-ghost", !active);
        $("archived-orders-view").classList.toggle("btn-ghost", active);
        $("admin-orders-wrap").hidden = !active;
        $("order-toolbar").hidden = !active;
        $("order-stats").hidden = !active;
        $("archive-eligible-btn").hidden = !active;
        $("archived-order-tools").hidden = active;
        const count = active ? state.orders.length : state.archivedOrders.length;
        $("orders-count").textContent = `${count} ${count === 1 ? "order" : "orders"}`;
    }

    async function archiveEligibleOrders() {
        if (state.archivingOrders) return;
        const eligible = state.orders.filter(order => ["completed", "cancelled"].includes(order.order_status));
        if (!eligible.length) return;
        const count = eligible.length;
        if (!window.confirm(`Archive ${count} completed or cancelled ${count === 1 ? "order" : "orders"}? They will remain in Supabase and can be restored.`)) return;
        state.archivingOrders = true;
        const button = $("archive-eligible-btn");
        setButtonLoading(button, true, "Archiving...");
        try {
            const { error } = await state.supabase.from("orders")
                .update({ archived_at: new Date().toISOString() })
                .in("id", eligible.map(order => order.id)).is("archived_at", null);
            if (error) throw error;
            showFeedback(`${count} ${count === 1 ? "order" : "orders"} archived. Stock and reservations were not changed.`);
            await loadOrders();
        } catch (error) {
            showFeedback(readableError(error, "Orders could not be archived. Please retry."), "error");
        } finally {
            state.archivingOrders = false;
            setButtonLoading(button, false);
            renderOrders();
        }
    }

    async function restoreArchivedOrder(id, button) {
        if (state.restoringOrder) return;
        state.restoringOrder = true;
        setButtonLoading(button, true, "Restoring...");
        try {
            const { error } = await state.supabase.from("orders").update({ archived_at: null }).eq("id", Number(id));
            if (error) throw error;
            showFeedback("Order restored to active orders. Stock and reservations were not changed.");
            await loadOrders();
        } catch (error) {
            showFeedback(readableError(error, "The order could not be restored. Please retry."), "error");
        } finally {
            state.restoringOrder = false;
            setButtonLoading(button, false);
        }
    }

    function allowedOrderStatuses(order) {
        const transitions = {
            pending: ["pending", "confirmed", "cancelled"],
            confirmed: ["confirmed", "processing", "ready_for_delivery", "ready_for_collection", "completed", "cancelled"],
            processing: ["processing", "ready_for_delivery", "ready_for_collection", "completed", "cancelled"],
            ready_for_delivery: ["ready_for_delivery", "completed", "cancelled"],
            ready_for_collection: ["ready_for_collection", "completed", "cancelled"],
            completed: ["completed"],
            cancelled: ["cancelled"]
        };
        return (transitions[order.order_status] || [order.order_status]).filter(status => {
            if (status === "ready_for_delivery") return order.fulfilment_method === "delivery";
            if (status === "ready_for_collection") return order.fulfilment_method === "collection";
            return true;
        });
    }

    function addressDetails(order) {
        if (order.fulfilment_method === "collection") {
            return `<p><strong>Pickup location:</strong> ${escapeHTML(order.collection_location || "Farmers' Haus, North Legon")}</p>
                <p><strong>Pickup deadline:</strong> ${order.collection_deadline ? escapeHTML(orderDate(order.collection_deadline)) : "Set when the order is confirmed"}</p>
                ${orderIsOverdue(order) ? '<p class="order-overdue-copy">This pickup is overdue. It has not been cancelled.</p>' : ""}`;
        }
        const address = order.delivery_address || {};
        return `<p><strong>Region:</strong> ${escapeHTML(address.region)}</p>
            <p><strong>City / town:</strong> ${escapeHTML(address.town)}</p>
            <p><strong>Area:</strong> ${escapeHTML(address.area)}</p>
            ${address.address && address.address !== address.area ? `<p><strong>Existing address details:</strong> ${escapeHTML(address.address)}</p>` : ""}
            ${address.digitalAddress ? `<p><strong>Digital address:</strong> ${escapeHTML(address.digitalAddress)}</p>` : ""}
            ${address.landmark ? `<p><strong>Landmark:</strong> ${escapeHTML(address.landmark)}</p>` : ""}
            ${address.instructions ? `<p><strong>Instructions:</strong> ${escapeHTML(address.instructions)}</p>` : ""}`;
    }

    function openOrderDetails(id) {
        const order = [...state.orders, ...state.archivedOrders].find(item => item.id === Number(id));
        if (!order) return;
        state.activeOrderId = order.id;
        showAlert("order-edit-error", "");
        $("order-modal-title").textContent = `Order ${order.order_number}`;
        const items = (order.order_items || []).map(item => `
            <tr><td>${escapeHTML(item.product_name)}</td><td>${Number(item.quantity)}</td>
                <td>${money(item.unit_price)}</td><td>${money(item.line_total)}</td></tr>`).join("");
        $("order-detail-body").innerHTML = `
            <section class="order-detail-section">
                <h3>Order information</h3>
                <p><strong>Order ID:</strong> ${escapeHTML(order.order_number)}</p>
                <p><strong>Created:</strong> ${escapeHTML(orderDate(order.created_at))}</p>
                <p><strong>Customer:</strong> ${escapeHTML(order.customer_name)}</p>
                <p><strong>Phone:</strong> ${escapeHTML(order.customer_phone)}</p>
                <p><strong>Payment:</strong> ${escapeHTML(paymentStatusLabel(order.payment_status))}</p>
                <p><strong>Order status:</strong> ${escapeHTML(orderStatusLabel(order.order_status))}</p>
            </section>
            <section class="order-detail-section">
                <h3>${order.fulfilment_method === "collection" ? "Pickup details" : "Delivery details"}</h3>
                ${addressDetails(order)}
            </section>
            <section class="order-detail-section">
                <h3>Items and total</h3>
                <table class="order-items-table"><thead><tr><th>Product</th><th>Qty</th><th>Unit price</th><th>Total</th></tr></thead>
                <tbody>${items}</tbody></table>
                <p><strong>Order total: ${money(order.total_amount)}</strong></p>
            </section>`;

        const allowed = allowedOrderStatuses(order);
        $("order-status-edit").innerHTML = allowed.map(status =>
            `<option value="${escapeHTML(status)}">${escapeHTML(orderStatusLabel(status))}</option>`
        ).join("");
        $("order-status-edit").value = order.order_status;
        $("order-payment-edit").value = order.payment_status;
        $("order-save-btn").disabled = false;
        $("order-modal").hidden = false;
        document.body.classList.add("modal-open");
    }

    function closeOrderDetails() {
        $("order-modal").hidden = true;
        document.body.classList.remove("modal-open");
        state.activeOrderId = null;
    }

    async function saveOrderChanges() {
        if (state.activeOrderId === null || state.savingOrder) return;
        const order = state.orders.find(item => item.id === state.activeOrderId);
        if (!order) return;
        const orderStatus = $("order-status-edit").value;
        const paymentStatus = $("order-payment-edit").value;
        if (!allowedOrderStatuses(order).includes(orderStatus)) {
            showAlert("order-edit-error", "That order status transition is not available.");
            return;
        }

        state.savingOrder = true;
        const button = $("order-save-btn");
        setButtonLoading(button, true, "Saving...");
        showAlert("order-edit-error", "");
        try {
            const { error } = await state.supabase
                .from("orders")
                .update({ order_status: orderStatus, payment_status: paymentStatus })
                .eq("id", state.activeOrderId);
            if (error) throw error;
            closeOrderDetails();
            showFeedback("Order status saved. Payment status remains independent.");
            await loadOrders();
        } catch (error) {
            showAlert("order-edit-error", readableError(error, "Order changes could not be saved. Please retry."));
        } finally {
            state.savingOrder = false;
            setButtonLoading(button, false);
        }
    }

    async function loadProducts() {
        const wrap = $("admin-products-wrap");
        wrap.setAttribute("aria-busy", "true");
        $("stats-grid").classList.add("is-loading");
        $("stats-grid").setAttribute("aria-busy", "true");
        $("admin-count").textContent = "Loading…";
        $("recent-list").setAttribute("aria-busy", "true");
        wrap.innerHTML = `<div class="admin-loading-cards" aria-hidden="true">${Array.from({ length: 4 }, () => `
            <div class="admin-loading-card"><span class="admin-loading-thumb skeleton"></span><div class="admin-loading-copy"><span class="skeleton skeleton-line"></span><span class="skeleton skeleton-line is-short"></span></div><span class="skeleton skeleton-line"></span><span class="skeleton skeleton-line is-short"></span></div>
        `).join("")}</div><table class="admin-table admin-loading-table" aria-hidden="true"><tbody>${Array.from({ length: 5 }, () => '<tr><td><span class="skeleton skeleton-line"></span></td><td><span class="skeleton skeleton-line"></span></td><td><span class="skeleton skeleton-line"></span></td><td><span class="skeleton skeleton-line is-short"></span></td><td><span class="skeleton skeleton-line"></span></td><td><span class="skeleton skeleton-line"></span></td></tr>').join("")}</tbody></table>`;
        $("recent-list").innerHTML = Array.from({ length: 3 }, () => '<div class="recent-item"><span class="skeleton skeleton-line"></span><span class="skeleton skeleton-line is-short"></span></div>').join("");

        try {
            const { data, error } = await state.supabase
                .from("products")
                .select("*")
                .order("updated_at", { ascending: false });
            if (error) throw error;

            state.products = data || [];
            updateDashboard();
            $("recent-list").setAttribute("aria-busy", "false");
            $("stats-grid").classList.remove("is-loading");
            $("stats-grid").setAttribute("aria-busy", "false");
            wrap.setAttribute("aria-busy", "false");
            populateCategoryFilter();
            renderProducts();
        } catch (error) {
            const message = escapeHTML(readableError(error, "Check your connection and try again."));
            wrap.innerHTML = `<p class="admin-loading" role="alert">Could not load products. ${message}</p><button type="button" class="btn btn-small" id="retry-products">Retry</button>`;
            wrap.setAttribute("aria-busy", "false");
            $("recent-list").textContent = "Dashboard data could not be loaded.";
            $("recent-list").setAttribute("aria-busy", "false");
            $("stats-grid").classList.remove("is-loading");
            $("stats-grid").setAttribute("aria-busy", "false");
            $("admin-count").textContent = "Unavailable";
            ["stat-total", "stat-available", "stat-out", "stat-featured", "stat-recent"].forEach(id => { $(id).textContent = "—"; });
            $("retry-products").addEventListener("click", loadProducts, { once: true });
            return;
        }
    }

    function updateDashboard() {
        const products = state.products;
        const now = Date.now();
        const sevenDays = 7 * 86400000;

        $("stat-total").textContent = products.length;
        $("stat-available").textContent = products.filter(
            p => getStockStatus(p) === "available"
        ).length;
        $("stat-out").textContent = products.filter(
            p => ["sold-out", "expired", "hidden"].includes(getStockStatus(p))
        ).length;
        $("stat-featured").textContent = products.filter(p => p.featured).length;
        $("stat-recent").textContent = products.filter(p =>
            p.updated_at && now - new Date(p.updated_at).getTime() <= sevenDays
        ).length;

        const recent = [...products]
            .sort((a, b) => new Date(b.updated_at || 0) - new Date(a.updated_at || 0))
            .slice(0, 5);

        $("recent-list").innerHTML = recent.length
            ? recent.map(p => `
                <div class="recent-item">
                    <strong>${escapeHTML(p.name)}</strong>
                    <span>${escapeHTML(p.brand || p.category || "")}</span>
                    <small>${p.updated_at ? new Date(p.updated_at).toLocaleDateString() : "No date"}</small>
                </div>
            `).join("")
            : "<p>No products updated yet.</p>";
    }

    function populateCategoryFilter() {
        const select = $("admin-category-filter");
        const current = select.value;

        const categories = [...new Set(
            state.products.map(p => p.category).filter(Boolean)
        )].sort();

        select.innerHTML = '<option value="All">All categories</option>' +
            categories.map(category =>
                `<option value="${escapeHTML(category)}">${escapeHTML(category)}</option>`
            ).join("");

        if (categories.includes(current)) select.value = current;
    }

    function renderProducts() {
    const query = $("admin-search").value.trim().toLowerCase();
    const category = $("admin-category-filter").value;
    const status = $("admin-status-filter").value;

    const filtered = state.products.filter(product => {
        const searchable = [
            product.name,
            product.brand,
            product.category,
            product.description,
            JSON.stringify(product.specs || {})
        ].join(" ").toLowerCase();

        return (!query || searchable.includes(query)) &&
            (category === "All" || product.category === category) &&
            (status === "all" || getStockStatus(product) === status);
    });

    $("admin-count").textContent =
        `${filtered.length} ${filtered.length === 1 ? "item" : "items"}`;

    const wrap = $("admin-products-wrap");

    if (!filtered.length) {
        wrap.innerHTML = '<p class="admin-loading">No products match your filters.</p>';
        wrap.setAttribute("aria-busy", "false");
        return;
    }

    wrap.innerHTML = `
        <div class="admin-mobile-list">
            ${filtered.map(product => {
                const productStatus = getStockStatus(product);
                const image = getImageUrl(product.image);

                return `
                    <article class="admin-item-card">
                        <div class="admin-item-top">
                            ${image
                                ? `<img src="${escapeHTML(image)}" alt="" class="admin-thumb" onerror="this.style.display='none'">`
                                : `<div class="admin-thumb-ph">${escapeHTML((product.name || "?").charAt(0))}</div>`
                            }
                            <div class="admin-item-title">
                                <strong>${escapeHTML(product.name)}</strong>
                                <div class="admin-item-sub">
                                    ${escapeHTML(product.brand || "")} · ${escapeHTML(product.category || "")}
                                </div>
                            </div>
                        </div>

                        <div>
                            <strong>${money(product.sale_price || product.price)}</strong>
                            ${product.sale_price
                                ? `<small class="admin-old-price">${money(product.price)}</small>`
                                : ""}
                        </div>

                        <div class="admin-badges">
                            <span class="status-pill status-${productStatus}">
                                ${statusLabel(productStatus)}
                            </span>
                            <span class="status-pill ${Number(product.stock_quantity || 0) > 0 && Number(product.stock_quantity) <= state.lowStockThreshold ? "status-low-stock" : ""}">
                                ${escapeHTML(stockLabel(product))}
                            </span>
                        </div>

                        <div class="admin-item-actions">
                            <button type="button" class="btn btn-ghost btn-small" data-edit="${product.id}">Edit</button>
                            <button type="button" class="btn btn-ghost btn-small admin-btn-danger" data-delete="${product.id}">Delete</button>
                        </div>
                    </article>
                `;
            }).join("")}
        </div>

        <table class="admin-table">
            <thead>
                <tr>
                    <th>Product</th>
                    <th>Category</th>
                    <th>Price</th>
                    <th>Stock</th>
                    <th>Status</th>
                    <th>Actions</th>
                </tr>
            </thead>
            <tbody>
                ${filtered.map(product => {
                    const productStatus = getStockStatus(product);
                    const image = getImageUrl(product.image);

                    return `
                        <tr>
                            <td>
                                <div class="admin-product-cell">
                                    ${image
                                        ? `<img src="${escapeHTML(image)}" alt="" class="admin-product-thumb" onerror="this.style.display='none'">`
                                        : ""}
                                    <div>
                                        <strong>${escapeHTML(product.name)}</strong>
                                        <small>${escapeHTML(product.brand || "")}</small>
                                    </div>
                                </div>
                            </td>
                            <td>${escapeHTML(product.category)}</td>
                            <td>
                                <strong>${money(product.sale_price || product.price)}</strong>
                                ${product.sale_price
                                    ? `<small class="admin-old-price">${money(product.price)}</small>`
                                    : ""}
                            </td>
                            <td><span class="stock-count ${Number(product.stock_quantity || 0) > 0 && Number(product.stock_quantity) <= state.lowStockThreshold ? "is-low" : ""}">${escapeHTML(stockLabel(product))}</span></td>
                            <td><span class="status-pill status-${productStatus}">${statusLabel(productStatus)}</span></td>
                            <td>
                                <div class="admin-row-actions">
                                    <button type="button" class="btn btn-ghost btn-small" data-edit="${product.id}">Edit</button>
                                    <button type="button" class="btn btn-ghost btn-small admin-btn-danger" data-delete="${product.id}">Delete</button>
                                </div>
                            </td>
                        </tr>
                    `;
                }).join("")}
            </tbody>
        </table>
    `;
}

    function openProductModal(product = null) {
        state.previewUrls.forEach(url => URL.revokeObjectURL(url));
        state.previewUrls.clear();
        state.editingId = product?.id ?? null;
        state.images = product ? productImages(product) : [];
        state.originalImages = [...state.images];
        state.newFiles = [];

        $("product-form").reset();
        showAlert("form-error", "");

        $("modal-title").textContent = product ? "Edit product" : "Add product";
        $("save-product-btn").textContent = product ? "Save changes" : "Save product";

        $("f-name").value = product?.name || "";
        $("f-brand").value = product?.brand || "";
        $("f-category").value = product?.category || "Laptops";
        $("f-pickup-location").value = product?.pickup_location || "Farmers' Haus, North Legon";
        $("f-price").value = product?.price ?? "";
        $("f-sale-price").value = product?.sale_price ?? "";
        $("f-stock").value = product?.stock_quantity ?? 1;
        $("f-hue").value = product?.hue ?? 210;
        $("f-available").checked = product?.is_available ?? true;
        $("f-featured").checked = product?.featured ?? false;
        $("f-description").value = product?.description || "";

        renderImagePreviews();
        renderSpecs(product?.specs || {});
        $("image-section").open = Boolean(product && state.images.length);
        $("specs-section").open = Boolean(product && Object.keys(product.specs || {}).length);
        $("product-modal").hidden = false;
        document.body.classList.add("modal-open");
        $("f-name").focus();
    }

    function closeProductModal() {
        $("product-modal").hidden = true;
        document.body.classList.remove("modal-open");
        state.editingId = null;
        state.images = [];
        state.originalImages = [];
        state.newFiles = [];
        state.previewUrls.forEach(url => URL.revokeObjectURL(url));
        state.previewUrls.clear();
        $("image-upload-status").hidden = true;
    }

    function renderImagePreviews() {
        const grid = $("image-preview-grid");
        const entries = [
            ...state.images.map((src, index) => ({
                src: getImageUrl(src),
                label: "Existing image",
                index,
                existing: true
            })),
            ...state.newFiles.map((file, index) => ({
                src: state.previewUrls.get(file) || (() => {
                    const url = URL.createObjectURL(file);
                    state.previewUrls.set(file, url);
                    return url;
                })(),
                label: file.name,
                index,
                existing: false
            }))
        ];

        grid.innerHTML = entries.map((entry, index) => `
            <div class="image-preview-card ${index === 0 ? "is-primary" : ""}">
                <div class="image-preview-media">
                    <img src="${escapeHTML(entry.src)}" alt="${escapeHTML(entry.label)}">
                    ${index === 0 ? '<span class="image-primary-badge">Main image</span>' : ""}
                </div>
                <div class="image-preview-actions">
                    <button type="button" class="image-mini-btn danger" data-remove-image="${index}" aria-label="Remove image">Remove</button>
                </div>
            </div>
        `).join("");
    }

    function addFiles(fileList) {
        if (state.saving) return;
        const incoming = Array.from(fileList || []);

        for (const file of incoming) {
            if (!ALLOWED_TYPES.includes(file.type)) {
                showAlert("form-error", "Only JPEG, PNG and WebP images are allowed.");
                continue;
            }

            if (file.size > MAX_FILE_SIZE) {
                showAlert("form-error", `${file.name} exceeds the 5 MB limit.`);
                continue;
            }

            if (state.images.length + state.newFiles.length >= MAX_IMAGES) {
                showAlert("form-error", `You can add a maximum of ${MAX_IMAGES} images.`);
                break;
            }

            state.newFiles.push(file);
        }

        renderImagePreviews();
    }

    function removeImage(index) {
        if (state.saving) return;
        if (index < state.images.length) {
            state.images.splice(index, 1);
        } else {
            const [removed] = state.newFiles.splice(index - state.images.length, 1);
            if (removed) {
                const preview = state.previewUrls?.get(removed);
                if (preview) URL.revokeObjectURL(preview);
                state.previewUrls?.delete(removed);
            }
        }
        renderImagePreviews();
    }

    function showUploadProgress(label, percent) {
        const status = $("image-upload-status");
        status.hidden = false;
        $("image-upload-label").textContent = label;
        $("image-upload-progress").value = percent;
    }

    function setImageControlsDisabled(disabled) {
        $("image-input").disabled = disabled;
        $("image-browse-btn").disabled = disabled;
        $("image-preview-grid").querySelectorAll("[data-remove-image]").forEach(button => {
            button.disabled = disabled;
        });
    }

    function uploadStorageFile(file, path, onProgress) {
        return state.supabase.auth.getSession().then(({ data, error }) => {
            if (error) throw error;
            const token = data?.session?.access_token;
            if (!token) throw new Error("Your admin session expired. Sign in again and retry the upload.");

            return new Promise((resolve, reject) => {
                const xhr = new XMLHttpRequest();
            const url = `${CONFIG.url.replace(/\/+$/, "")}/storage/v1/object/${encodeURIComponent(BUCKET)}/${path.split("/").map(encodeURIComponent).join("/")}`;
                xhr.open("POST", url);
                xhr.setRequestHeader("Authorization", `Bearer ${token}`);
                xhr.setRequestHeader("apikey", CONFIG.publishableKey);
                xhr.setRequestHeader("Content-Type", file.type);
                xhr.setRequestHeader("Cache-Control", "max-age=3600");
                xhr.setRequestHeader("x-upsert", "false");
                xhr.upload.addEventListener("progress", event => {
                    if (event.lengthComputable) onProgress(event.loaded / event.total);
                });
                xhr.addEventListener("load", () => {
                    if (xhr.status >= 200 && xhr.status < 300) resolve();
                    else {
                        let message = "Image upload failed.";
                        try { message = JSON.parse(xhr.responseText).message || message; } catch { }
                        reject(new Error(message));
                    }
                });
                xhr.addEventListener("error", () => reject(new Error("Image upload failed because of a connection problem.")));
                xhr.addEventListener("abort", () => reject(new Error("Image upload was cancelled.")));
                xhr.send(file);
            });
        });
    }

    async function uploadNewImages() {
        const uploaded = [];
        const files = [...state.newFiles];
        const totalBytes = Math.max(1, files.reduce((sum, file) => sum + file.size, 0));
        let completedBytes = 0;

        for (let index = 0; index < files.length; index += 1) {
            const file = files[index];
            const extension = file.name.split(".").pop().toLowerCase();
            const path = `products/${Date.now()}-${crypto.randomUUID()}.${extension}`;

            showUploadProgress(`Uploading image ${index + 1} of ${files.length}…`, Math.round(completedBytes / totalBytes * 100));
            try {
                await uploadStorageFile(file, path, progress => {
                    const percent = Math.round((completedBytes + file.size * progress) / totalBytes * 100);
                    $("image-upload-progress").value = percent;
                    $("image-upload-label").textContent = `Uploading image ${index + 1} of ${files.length}… ${percent}%`;
                });
            } catch (error) {
                error.isImageUpload = true;
                throw error;
            }

            const { data } = state.supabase.storage
                .from(BUCKET)
                .getPublicUrl(path);

            uploaded.push({ path, url: data.publicUrl });
            completedBytes += file.size;
        }

        return uploaded;
    }

    function storagePathFromUrl(imageUrl) {
        try {
            const url = new URL(imageUrl);
            const marker = `/storage/v1/object/public/${BUCKET}/`;
            const index = url.pathname.indexOf(marker);
            return index < 0 ? null : decodeURIComponent(url.pathname.slice(index + marker.length));
        } catch {
            return null;
        }
    }

    async function cleanUploadedImages(images) {
        const paths = images.map(item => item.path).filter(Boolean);
        if (!paths.length) return false;
        try {
            const { error } = await state.supabase.storage.from(BUCKET).remove(paths);
            if (error) throw error;
            return false;
        } catch (error) {
            console.warn("[TechDistrict admin] Could not clean up unused uploads", error);
            return true;
        }
    }

    async function removeUnusedImages(images, productId) {
        const usedElsewhere = new Set(state.products
            .filter(product => product.id !== productId)
            .flatMap(product => productImages(product)));
        const paths = images
            .filter(image => !usedElsewhere.has(image))
            .map(storagePathFromUrl)
            .filter(Boolean);
        if (!paths.length) return false;
        try {
            const { error } = await state.supabase.storage.from(BUCKET).remove(paths);
            if (error) throw error;
            return false;
        } catch (error) {
            console.warn("[TechDistrict admin] Could not remove replaced product images", error);
            return true;
        }
    }

     const STANDARD_SPEC_TITLES = [
        "Processor",
        "Generation",
        "Memory (RAM)",
        "Storage",
        "Display",
        "Graphics",
        "Keyboard",
        "Wireless",
        "Battery",
        "Audio & Speakers",
        "Ports",
        "Camera / Extras",
        "Charger",
        "Condition"
    ];

    const SPEC_TITLE_ALIASES = {
        "Memory (RAM)": ["Memory", "RAM"],
        "Camera / Extras": ["Camera"]
    };

    function renderSpecs(specs) {
        const editor = $("specs-editor");
        editor.innerHTML = "";

        const entries = Object.entries(specs || {});
        const usedKeys = new Set();

        // Always render the standard specifications in the agreed order.
        STANDARD_SPEC_TITLES.forEach(title => {
            const possibleKeys = [title, ...(SPEC_TITLE_ALIASES[title] || [])];

            const matchingEntry = entries.find(([key]) =>
                possibleKeys.includes(key) && !usedKeys.has(key)
            );

            let value = "";

            if (matchingEntry) {
                usedKeys.add(matchingEntry[0]);
                value = matchingEntry[1];
            }

            addSpecRow(title, value, true);
        });

        // Preserve all existing custom specifications after the standard ones.
        entries.forEach(([key, value]) => {
            if (!usedKeys.has(key)) {
                addSpecRow(key, value);
            }
        });
    }

    function addSpecRow(key = "", value = "", isStandard = false) {
        const row = document.createElement("div");
        row.className = "spec-row";

        if (isStandard) {
            row.dataset.standard = "true";
        }

        row.innerHTML = `
            <input
                type="text"
                class="spec-key"
                list="spec-title-options"
                placeholder="Specification (or type a custom title)"
                maxlength="80"
                value="${escapeHTML(key)}"
                ${isStandard ? "readonly" : ""}
            >
            <input
                type="text"
                class="spec-value"
                placeholder="Value (e.g. 16GB)"
                maxlength="160"
                value="${escapeHTML(value)}"
            >
            <button
                type="button"
                class="btn btn-ghost btn-small spec-remove"
                aria-label="Remove specification"
                ${isStandard ? "disabled" : ""}
            >×</button>
        `;

        $("specs-editor").appendChild(row);
    }

    function collectSpecs() {
        const specs = {};
        const seenTitles = new Set();

        document.querySelectorAll(".spec-row").forEach(row => {
            const key = row.querySelector(".spec-key").value.trim();
            const value = row.querySelector(".spec-value").value.trim();

            if (!key || !value) return;

            const normalizedKey = key.toLowerCase();

            if (seenTitles.has(normalizedKey)) {
                return;
            }

            seenTitles.add(normalizedKey);
            specs[key] = value;
        });

        return specs;
    }

    async function saveProduct(event) {
        event.preventDefault();
        if (state.saving) return;
        showAlert("form-error", "");

        const name = $("f-name").value.trim();
        const category = $("f-category").value.trim();
        const price = Number($("f-price").value);
        const saleRaw = $("f-sale-price").value.trim();
        const salePrice = saleRaw === "" ? null : Number(saleRaw);
        const stock = Number($("f-stock").value);

        if (!name || !category || !Number.isFinite(price) || price <= 0) {
            showAlert("form-error", "Enter a product name, category and valid price.");
            return;
        }

        if (salePrice !== null && (!Number.isFinite(salePrice) || salePrice <= 0 || salePrice >= price)) {
            showAlert("form-error", "Sale price must be greater than zero and lower than the normal price.");
            return;
        }

        if (!Number.isInteger(stock) || stock < 0) {
            showAlert("form-error", "Stock quantity must be a whole number of zero or more.");
            return;
        }
        
                const specs = collectSpecs();

        const specRows = [...document.querySelectorAll(".spec-row")];
        const enteredTitles = specRows
            .map(row => row.querySelector(".spec-key").value.trim().toLowerCase())
            .filter(Boolean);

        if (new Set(enteredTitles).size !== enteredTitles.length) {
            showAlert("form-error", "Each specification title must be unique. Please remove duplicate titles.");
            return;
        }

        if (state.images.length + state.newFiles.length > MAX_IMAGES) {
            showAlert("form-error", `You can add a maximum of ${MAX_IMAGES} images.`);
            return;
        }

        const button = $("save-product-btn");
        state.saving = true;
        setButtonLoading(button, true, "Saving...");
        setImageControlsDisabled(true);
        const uploaded = [];
        let productSaved = false;

        try {
            uploaded.push(...await uploadNewImages());
            const images = [...state.images, ...uploaded.map(item => item.url)];

            const payload = {
                name,
                brand: $("f-brand").value.trim() || null,
                category,
                pickup_location: $("f-pickup-location").value,
                price,
                sale_price: salePrice,
                stock_quantity: stock,
                hue: Math.min(360, Math.max(0, Number($("f-hue").value) || 210)),
                is_available: $("f-available").checked,
                featured: $("f-featured").checked,
                description: $("f-description").value.trim(),
                specs: collectSpecs(),
                images,
                image: images[0] || null,
                updated_at: new Date().toISOString()
            };

            const savedId = state.editingId;
            const previousImages = [...state.originalImages];
            if (savedId !== null) {
                const { error } = await state.supabase
                    .from("products")
                    .update(payload)
                    .eq("id", savedId);

                if (error) throw error;
            } else {
                const { error } = await state.supabase
                    .from("products")
                    .insert(payload);

                if (error) throw error;
            }
            productSaved = true;

            const wasEditing = savedId !== null;
            const removedImages = previousImages.filter(image => !state.images.includes(image));
            const cleanupFailed = wasEditing && await removeUnusedImages(removedImages, savedId);
            $("image-upload-status").hidden = true;
            closeProductModal();
            showFeedback(cleanupFailed
                ? "Product saved, but an unused image could not be removed from storage."
                : (wasEditing ? "Product changes saved." : "Product added."));
            await loadProducts();
        } catch (error) {
            console.error("[TechDistrict admin] Product save failed", error);
            const orphanCleanupFailed = !productSaved && await cleanUploadedImages(uploaded);
            $("image-upload-status").hidden = true;
            const message = error.isImageUpload
                ? `Image upload failed: ${error.message || "check your connection and try again"}. Your selected images and form entries are still available.`
                : readableError(error, "We couldn't save this product. Check your connection and try again; your form entries are still available.");
            showAlert("form-error", `${message}${orphanCleanupFailed ? " An uploaded file could not be cleaned up; contact an administrator to remove it." : ""}`);
        } finally {
            state.saving = false;
            setImageControlsDisabled(false);
            setButtonLoading(button, false);
        }
    }

    function openDeleteModal(id) {
        const product = state.products.find(p => p.id === id);
        if (!product) return;

        state.deleteId = id;
        $("delete-message").textContent =
            `Are you sure you want to permanently delete "${product.name}"?`;
        $("delete-modal").hidden = false;
        document.body.classList.add("modal-open");
    }

    function closeDeleteModal() {
        $("delete-modal").hidden = true;
        document.body.classList.remove("modal-open");
        state.deleteId = null;
    }

    async function confirmDelete() {
        if (state.deleteId === null || state.deleting) return;

        const button = $("delete-confirm");
        const product = state.products.find(item => item.id === state.deleteId);
        state.deleting = true;
        setButtonLoading(button, true, "Deleting...");

        try {
            const { error } = await state.supabase
                .from("products")
                .delete()
                .eq("id", state.deleteId);

            if (error) throw error;

            const cleanupFailed = product
                ? await removeUnusedImages(productImages(product), product.id)
                : false;
            closeDeleteModal();
            showFeedback(cleanupFailed
                ? "Product deleted, but its unused images could not be removed from storage."
                : "Product deleted.");
            await loadProducts();
        } catch (error) {
            console.error("[TechDistrict admin] Product deletion failed", error);
            $("delete-message").textContent = readableError(error, "We couldn't delete this product. Please try again.");
        } finally {
            state.deleting = false;
            setButtonLoading(button, false);
        }
    }

    function bindEvents() {
        $("login-form").addEventListener("submit", handleLogin);
        $("logout-btn").addEventListener("click", handleLogout);

        $("add-product-btn").addEventListener("click", () => openProductModal());
        $("modal-close").addEventListener("click", closeProductModal);
        $("modal-cancel").addEventListener("click", closeProductModal);
        $("product-form").addEventListener("submit", saveProduct);

        $("admin-search").addEventListener("input", renderProducts);
        $("admin-category-filter").addEventListener("change", renderProducts);
        $("admin-status-filter").addEventListener("change", renderProducts);
        $("low-stock-threshold").addEventListener("change", saveStorefrontSettings);

        $("order-search").addEventListener("input", renderOrders);
        $("archived-order-search").addEventListener("input", renderArchivedOrders);
        $("order-status-filter").addEventListener("change", renderOrders);
        $("order-payment-filter").addEventListener("change", renderOrders);
        $("order-fulfilment-filter").addEventListener("change", renderOrders);
        $("active-orders-view").addEventListener("click", () => setOrdersView("active"));
        $("archived-orders-view").addEventListener("click", () => setOrdersView("archived"));
        $("archive-eligible-btn").addEventListener("click", archiveEligibleOrders);

        $("admin-products-wrap").addEventListener("click", event => {
            const editButton = event.target.closest("[data-edit]");
            const deleteButton = event.target.closest("[data-delete]");

            if (editButton) {
                const product = state.products.find(p => p.id === Number(editButton.dataset.edit));
                if (product) openProductModal(product);
            }

            if (deleteButton) {
                openDeleteModal(Number(deleteButton.dataset.delete));
            }
        });

        $("admin-orders-wrap").addEventListener("click", event => {
            const viewButton = event.target.closest("[data-view-order]");
            const retryButton = event.target.closest("[data-retry-orders]");
            if (viewButton) openOrderDetails(viewButton.dataset.viewOrder);
            if (retryButton) loadOrders();
        });

        $("archived-orders-wrap").addEventListener("click", event => {
            const viewButton = event.target.closest("[data-view-order]");
            const restoreButton = event.target.closest("[data-restore-order]");
            if (viewButton) openOrderDetails(viewButton.dataset.viewOrder);
            if (restoreButton) restoreArchivedOrder(restoreButton.dataset.restoreOrder, restoreButton);
        });

        $("order-modal-close").addEventListener("click", closeOrderDetails);
        $("order-modal-cancel").addEventListener("click", closeOrderDetails);
        $("order-save-btn").addEventListener("click", saveOrderChanges);
        $("order-modal").addEventListener("click", event => {
            if (event.target === $("order-modal")) closeOrderDetails();
        });

        $("image-browse-btn").addEventListener("click", () => $("image-input").click());
        $("image-input").addEventListener("change", event => {
            addFiles(event.target.files);
            event.target.value = "";
        });

        $("image-dropzone").addEventListener("dragover", event => {
            event.preventDefault();
            $("image-dropzone").classList.add("drag-over");
        });

        $("image-dropzone").addEventListener("dragleave", () => {
            $("image-dropzone").classList.remove("drag-over");
        });

        $("image-dropzone").addEventListener("drop", event => {
            event.preventDefault();
            $("image-dropzone").classList.remove("drag-over");
            addFiles(event.dataTransfer.files);
        });

        $("image-preview-grid").addEventListener("click", event => {
            const button = event.target.closest("[data-remove-image]");
            if (button) removeImage(Number(button.dataset.removeImage));
        });

        $("add-spec-btn").addEventListener("click", () => addSpecRow());

        $("specs-editor").addEventListener("click", event => {
            const button = event.target.closest(".spec-remove");
            if (button) button.closest(".spec-row").remove();
        });

        $("delete-close").addEventListener("click", closeDeleteModal);
        $("delete-cancel").addEventListener("click", closeDeleteModal);
        $("delete-confirm").addEventListener("click", confirmDelete);

        $("product-modal").addEventListener("click", event => {
            if (event.target === $("product-modal")) closeProductModal();
        });

        $("delete-modal").addEventListener("click", event => {
            if (event.target === $("delete-modal")) closeDeleteModal();
        });

        document.addEventListener("keydown", event => {
            if (event.key === "Escape") {
                if (!$("product-modal").hidden) closeProductModal();
                if (!$("delete-modal").hidden) closeDeleteModal();
                if (!$("order-modal").hidden) closeOrderDetails();
            }
        });
    }

    async function initialize() {
        try {
            if (!CONFIG?.url || !CONFIG?.publishableKey) {
                throw new Error("Supabase configuration is missing.");
            }

            const client = window.TechDistrictSupa?.getClient?.();

            if (!client) {
                throw new Error("Supabase client could not be initialized. Check supabase-client.js.");
            }

            state.supabase = client;
            state.lowStockThreshold = DEFAULT_LOW_STOCK_THRESHOLD;
            $("low-stock-threshold").value = state.lowStockThreshold;
            bindEvents();

            const { data, error } = await state.supabase.auth.getSession();
            if (error) throw error;

            if (data.session?.user) {
                const authorized = await checkAdmin(data.session.user);

                if (authorized) {
                    state.user = data.session.user;
                    await openDashboard();
                } else {
                    await state.supabase.auth.signOut();
                    setView(false);
                }
            } else {
                setView(false);
            }

            state.supabase.auth.onAuthStateChange(async (event, session) => {
                if (event === "SIGNED_OUT") {
                    if (state.adminRealtimeChannel) {
                        state.supabase.removeChannel(state.adminRealtimeChannel);
                        state.adminRealtimeChannel = null;
                    }
                    state.user = null;
                    state.orders = [];
                    setView(false);
                } else if (event === "SIGNED_IN" && session?.user && !state.user) {
                    try {
                        if (await checkAdmin(session.user)) {
                            state.user = session.user;
                            await openDashboard();
                        } else {
                            await state.supabase.auth.signOut();
                            showAlert("auth-error", "This account is not authorized.");
                        }
                    } catch (error) {
                        showAlert("auth-error", readableError(error, "We couldn't verify this account. Please try again."));
                    }
                }
            });
        } catch (error) {
            setView(false);
            showAlert("auth-error", readableError(error, "We couldn't load the admin dashboard. Refresh the page and try again."));
        }
    }

    document.addEventListener("DOMContentLoaded", initialize);
})();
