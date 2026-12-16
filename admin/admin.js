(() => {
    "use strict";

    const CONFIG = window.TECHDISTRICT_SUPABASE;
    const BUCKET = CONFIG?.storageBucket || "product-images";
    const MAX_FILE_SIZE = 5 * 1024 * 1024;
    const MAX_IMAGES = 5;
    const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp"];

    const $ = (id) => document.getElementById(id);

    const state = {
        supabase: null,
        user: null,
        products: [],
        editingId: null,
        images: [],
        newFiles: [],
        deleteId: null,
        loading: false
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

    function setButtonLoading(button, loading, text) {
        if (!button) return;
        button.disabled = loading;
        if (loading) {
            button.dataset.originalText ||= button.textContent;
            button.textContent = text || "Please wait...";
        } else if (button.dataset.originalText) {
            button.textContent = button.dataset.originalText;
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
            showAlert("auth-error", error.message || "Unable to sign in.");
        } finally {
            setButtonLoading(button, false);
        }
    }

    async function handleLogout() {
        await state.supabase.auth.signOut();
        state.user = null;
        state.products = [];
        setView(false);
    }

    async function openDashboard() {
        setView(true);
        $("admin-email").textContent = state.user?.email || "";
        await loadProducts();
    }

    async function loadProducts() {
        const wrap = $("admin-products-wrap");
        wrap.innerHTML = '<p class="admin-loading">Loading products...</p>';

        const { data, error } = await state.supabase
            .from("products")
            .select("*")
            .order("updated_at", { ascending: false });

        if (error) {
            wrap.innerHTML = `<p class="admin-loading">Could not load products: ${escapeHTML(error.message)}</p>`;
            return;
        }

        state.products = data || [];
        updateDashboard();
        populateCategoryFilter();
        renderProducts();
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
                            <span class="status-pill">
                                Stock: ${Number(product.stock_quantity || 0)}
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
                            <td>${Number(product.stock_quantity || 0)}</td>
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
        state.editingId = product?.id ?? null;
        state.images = product ? productImages(product) : [];
        state.newFiles = [];

        $("product-form").reset();
        showAlert("form-error", "");

        $("modal-title").textContent = product ? "Edit product" : "Add product";
        $("save-product-btn").textContent = product ? "Save changes" : "Save product";

        $("f-name").value = product?.name || "";
        $("f-brand").value = product?.brand || "";
        $("f-category").value = product?.category || "Laptops";
        $("f-price").value = product?.price ?? "";
        $("f-sale-price").value = product?.sale_price ?? "";
        $("f-stock").value = product?.stock_quantity ?? 1;
        $("f-hue").value = product?.hue ?? 210;
        $("f-available").checked = product?.is_available ?? true;
        $("f-featured").checked = product?.featured ?? false;
        $("f-description").value = product?.description || "";

        renderImagePreviews();
        renderSpecs(product?.specs || {});
        $("product-modal").hidden = false;
        document.body.classList.add("modal-open");
        $("f-name").focus();
    }

    function closeProductModal() {
        $("product-modal").hidden = true;
        document.body.classList.remove("modal-open");
        state.editingId = null;
        state.images = [];
        state.newFiles = [];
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
                src: URL.createObjectURL(file),
                label: file.name,
                index,
                existing: false
            }))
        ];

        grid.innerHTML = entries.map((entry, index) => `
            <div class="image-preview-item">
                <img src="${escapeHTML(entry.src)}" alt="${escapeHTML(entry.label)}">
                ${index === 0 ? '<span class="image-main-label">Main image</span>' : ""}
                <button type="button" class="image-remove-btn" data-remove-image="${index}" aria-label="Remove image">×</button>
            </div>
        `).join("");
    }

    function addFiles(fileList) {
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
        if (index < state.images.length) {
            state.images.splice(index, 1);
        } else {
            state.newFiles.splice(index - state.images.length, 1);
        }
        renderImagePreviews();
    }

    async function uploadNewImages() {
        const uploaded = [];

        for (const file of state.newFiles) {
            const extension = file.name.split(".").pop().toLowerCase();
            const path = `products/${Date.now()}-${crypto.randomUUID()}.${extension}`;

            const { error } = await state.supabase.storage
                .from(BUCKET)
                .upload(path, file, {
                    cacheControl: "3600",
                    upsert: false,
                    contentType: file.type
                });

            if (error) throw error;

            const { data } = state.supabase.storage
                .from(BUCKET)
                .getPublicUrl(path);

            uploaded.push(data.publicUrl);
        }

        return uploaded;
    }

    function renderSpecs(specs) {
        const editor = $("specs-editor");
        editor.innerHTML = "";

        const entries = Object.entries(specs || {});
        if (!entries.length) {
            addSpecRow();
            return;
        }

        entries.forEach(([key, value]) => addSpecRow(key, value));
    }

    function addSpecRow(key = "", value = "") {
        const row = document.createElement("div");
        row.className = "spec-row";
        row.innerHTML = `
            <input type="text" class="spec-key" placeholder="Specification (e.g. RAM)" maxlength="80" value="${escapeHTML(key)}">
            <input type="text" class="spec-value" placeholder="Value (e.g. 16GB)" maxlength="160" value="${escapeHTML(value)}">
            <button type="button" class="btn btn-ghost btn-small spec-remove" aria-label="Remove specification">×</button>
        `;
        $("specs-editor").appendChild(row);
    }

    function collectSpecs() {
        const specs = {};

        document.querySelectorAll(".spec-row").forEach(row => {
            const key = row.querySelector(".spec-key").value.trim();
            const value = row.querySelector(".spec-value").value.trim();

            if (key && value) specs[key] = value;
        });

        return specs;
    }

    async function saveProduct(event) {
        event.preventDefault();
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

        if (state.images.length + state.newFiles.length > MAX_IMAGES) {
            showAlert("form-error", `You can add a maximum of ${MAX_IMAGES} images.`);
            return;
        }

        const button = $("save-product-btn");
        setButtonLoading(button, true, "Saving...");

        try {
            const uploaded = await uploadNewImages();
            const images = [...state.images, ...uploaded];

            const payload = {
                name,
                brand: $("f-brand").value.trim() || null,
                category,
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

            if (state.editingId !== null) {
                const { error } = await state.supabase
                    .from("products")
                    .update(payload)
                    .eq("id", state.editingId);

                if (error) throw error;
            } else {
                const { error } = await state.supabase
                    .from("products")
                    .insert(payload);

                if (error) throw error;
            }

            closeProductModal();
            await loadProducts();
        } catch (error) {
            showAlert("form-error", error.message || "Unable to save product.");
        } finally {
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
        if (state.deleteId === null) return;

        const button = $("delete-confirm");
        setButtonLoading(button, true, "Deleting...");

        try {
            const { error } = await state.supabase
                .from("products")
                .delete()
                .eq("id", state.deleteId);

            if (error) throw error;

            closeDeleteModal();
            await loadProducts();
        } catch (error) {
            $("delete-message").textContent =
                `Could not delete product: ${error.message}`;
        } finally {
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
                    state.user = null;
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
                        showAlert("auth-error", error.message);
                    }
                }
            });
        } catch (error) {
            setView(false);
            showAlert("auth-error", error.message || "Dashboard initialization failed.");
        }
    }

    document.addEventListener("DOMContentLoaded", initialize);
})();
