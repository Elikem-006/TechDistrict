// Shared cart logic: stored in localStorage so it persists across pages.
const CART_KEY = "techdistrict-cart";

// These are common town suggestions, and customers can still enter another town.
const GHANA_REGIONS = [
    ["Greater Accra", ["Accra", "Tema", "Madina", "Adenta", "Ashaiman", "Teshie", "Nungua", "Dansoman", "Kasoa", "Amasaman", "Dodowa", "Prampram", "Nsawam"]],
    ["Ashanti", ["Kumasi", "Obuasi", "Ejisu", "Konongo", "Mampong", "Offinso", "Bekwai", "Ejura", "Nkawie", "Juaben"]],
    ["Western", ["Takoradi", "Sekondi", "Tarkwa", "Axim", "Shama", "Agona Nkwanta", "Bogoso", "Prestea", "Elubo", "Half Assini"]],
    ["Central", ["Cape Coast", "Kasoa", "Winneba", "Mankessim", "Swedru", "Saltpond", "Elmina", "Komenda", "Agona Nsaba", "Assin Fosu"]],
    ["Eastern", ["Koforidua", "Nsawam", "Suhum", "Nkawkaw", "Akosombo", "Somanya", "Akim Oda", "Aburi", "Akropong", "Kibi"]],
    ["Volta", ["Ho", "Hohoe", "Keta", "Aflao", "Anloga", "Kpando", "Sogakope", "Akatsi", "Dzodze", "Denu"]],
    ["Northern", ["Tamale", "Yendi", "Savelugu", "Bimbilla", "Walewale", "Gushegu", "Karaga", "Tolon"]],
    ["Upper East", ["Bolgatanga", "Bawku", "Navrongo", "Zebilla", "Paga", "Sandema", "Tongo", "Fumbisi"]],
    ["Upper West", ["Wa", "Tumu", "Jirapa", "Nandom", "Lawra", "Nadowli", "Hamile", "Funsi"]],
    ["Bono", ["Sunyani", "Berekum", "Dormaa Ahenkro", "Wenchi", "Sampa", "Nsoatre", "Odumase", "Drobo"]],
    ["Bono East", ["Techiman", "Kintampo", "Nkoranza", "Atebubu", "Yeji", "Prang", "Tuobodom", "Jema"]],
    ["Ahafo", ["Goaso", "Kenyasi", "Mim", "Bechem", "Duayaw Nkwanta", "Hwidiem", "Kukuom"]],
    ["Western North", ["Sefwi Wiawso", "Bibiani", "Enchi", "Juaboso", "Bodi", "Dadieso", "Akontombra"]],
    ["Oti", ["Dambai", "Nkwanta", "Jasikan", "Kpassa", "Kadjebi", "Worawora", "Kete Krachi"]],
    ["Savannah", ["Damongo", "Bole", "Salaga", "Buipe", "Sawla", "Daboya", "Tinga"]],
    ["North East", ["Nalerigu", "Gambaga", "Walewale", "Chereponi", "Bunkpurugu", "Yagaba", "Nako"]]
];

function updateTownSuggestions(regionInput) {
    const region = GHANA_REGIONS.find(([name]) => name.toLowerCase() === regionInput.value.trim().toLowerCase());
    const list = document.getElementById("checkout-towns");
    if (!list) return;
    list.innerHTML = (region ? region[1] : []).map(town => `<option value="${town}"></option>`).join("");
}

const SHOP_COLLECTION_LOCATION = "Farmers' Haus, North Legon";

function cartPickupLocations(items = Cart.items()) {
    return [...new Set(getCartEntries(items).map(({ product }) =>
        product.pickupLocation || SHOP_COLLECTION_LOCATION
    ))];
}

// Free delivery rule: the cart needs at least one laptop AND one bag or accessory.
function qualifiesForFreeShipping(items) {
    const products = getCartEntries(items).map(e => e.product);

    const hasLaptop = products.some(p => p.category === "Laptops");
    const hasExtra = products.some(p =>
        ["Bags", "Accessories"].includes(p.category)
    );

    return hasLaptop && hasExtra;
}

const Cart = {
    // Reads the cart from localStorage. If nothing is saved, use an empty cart.
    items() {
        try {
            const data = JSON.parse(localStorage.getItem(CART_KEY));
            if (!data || typeof data !== "object" || Array.isArray(data)) return {};
            const clean = {};
            for (const [id, qty] of Object.entries(data)) {
                const n = Number(qty);
                if (Number.isFinite(n) && n > 0) clean[id] = Math.floor(n);
            }
            return clean;
        } catch {
            return {};
        }
    },
    // Saves the cart in localStorage, then redraws the cart drawer.
    save(items) {
        try {
            localStorage.setItem(CART_KEY, JSON.stringify(items));
        } catch { }
        renderCart();
    },
    // Adds one more of this product.
    add(id) {
        const target = PRODUCTS.find(p => p.id === Number(id));
        if (!target || isSoldOut(target)) return false;
        const items = this.items();
        if (target.stockQuantity !== undefined && target.stockQuantity !== null &&
            (items[id] || 0) >= Number(target.stockQuantity)) return false;
        items[id] = (items[id] || 0) + 1;
        this.save(items);
        return true;
    },
    // Changes the quantity. If it goes to 0 the product is removed.
    setQty(id, qty) {
        const items = this.items();
        const next = Math.floor(Number(qty));
        if (!Number.isFinite(next) || next <= 0) delete items[id];
        else {
            const product = PRODUCTS.find(p => p.id === Number(id));
            if (product?.stockQuantity !== undefined && product?.stockQuantity !== null &&
                next > Number(product.stockQuantity) && next > (items[id] || 0)) return false;
            items[id] = next;
        }
        this.save(items);
        return true;
    },
    count() {
        // Only count products that still exist in the catalogue with positive quantity.
        return Object.entries(this.items())
            .filter(([id, qty]) => qty > 0 && PRODUCTS.some(p => p.id === Number(id) && !isSoldOut(p)))
            .reduce((total, [, qty]) => total + qty, 0);
    },
};

function getCartEntries(items) {
    return Object.entries(items)
        .map(([id, qty]) => ({
            product: PRODUCTS.find(p => p.id === Number(id)),
            qty
        }))
        .filter(e => e.product && e.qty > 0 && !isSoldOut(e.product));
}

// Redraws the cart drawer and badge counts.
function renderCart() {
    const items = Cart.items();
    const count = Cart.count();
    document.querySelectorAll("[data-cart-count]").forEach(el => {
        el.textContent = count;
    });

    const list = document.getElementById("cart-items");
    const totalEl = document.getElementById("cart-total");
    const shippingEl = document.getElementById("cart-shipping");

    if (!list || !totalEl) return;

    const entries = getCartEntries(items);

    if (entries.length === 0) {
        list.innerHTML = `<li class="cart-empty">Your cart is empty.</li>`;
        totalEl.textContent = formatPrice(0);
        if (shippingEl) {
            shippingEl.className = "cart-shipping";
            shippingEl.textContent = "Add a laptop + a bag or accessory to qualify for free delivery in Accra.";
        }
        return;
    }

    list.innerHTML = entries.map(({ product: p, qty }) => {
        const capacity = p.specs && p.specs.Capacity ? ` (${escapeHTML(p.specs.Capacity)})` : "";
        return `
        <li class="cart-item">
            <div class="cart-thumb">${productMedia(p)}</div>
            <div class="cart-info">
                <a class="cart-item-link" href="product.html?id=${Number(p.id)}">${escapeHTML(p.name)}${capacity}</a>
                <span>${formatPrice(currentPrice(p))}</span>
            </div>
            <div class="cart-controls">
                <div class="qty">
                    <button type="button" aria-label="Decrease quantity of ${escapeHTML(p.name)}" data-qty="${Number(p.id)}" data-delta="-1">&minus;</button>
                    <span aria-label="Quantity">${qty}</span>
                    <button type="button" aria-label="Increase quantity of ${escapeHTML(p.name)}" data-qty="${Number(p.id)}" data-delta="1" ${p.stockQuantity !== undefined && p.stockQuantity !== null && qty >= Number(p.stockQuantity) ? "disabled aria-disabled=\"true\"" : ""}>+</button>
                </div>
                <button type="button" class="cart-remove" data-remove="${Number(p.id)}" aria-label="Remove ${escapeHTML(p.name)} from cart">Remove</button>
            </div>
        </li>`;
    }).join("");

    const total = entries.reduce((sum, e) => sum + currentPrice(e.product) * e.qty, 0);
    totalEl.textContent = formatPrice(total);

    if (shippingEl) {
        const qualified = qualifiesForFreeShipping(items);
        const hasLaptop = entries.some(e => e.product.category === "Laptops");
        shippingEl.className = qualified ? "cart-shipping qualified" : "cart-shipping";
        if (qualified) {
            shippingEl.textContent = "Free delivery in Accra: Qualified!";
        } else if (hasLaptop) {
            shippingEl.textContent = "Add any bag or accessory to unlock free delivery in Accra.";
        } else {
            shippingEl.textContent = "Add a laptop with your item(s) to unlock free delivery in Accra.";
        }
    }
}

function checkoutDialogMarkup() {
    const regionOptions = GHANA_REGIONS.map(([region]) => `<option value="${region}"></option>`).join("");

    return `
        <div class="checkout-dialog-card">
            <div class="checkout-dialog-head">
                <div>
                    <p class="eyebrow">Checkout</p>
                    <h2 id="checkout-title">Your order details</h2>
                </div>
                <button type="button" class="icon-btn" data-checkout-close aria-label="Close checkout">×</button>
            </div>
            <form id="checkout-form" class="checkout-form" novalidate>
                <div id="checkout-error" class="checkout-error" role="alert" aria-live="assertive" hidden></div>
                <div id="checkout-order-reference" class="checkout-order-reference" role="status" aria-live="polite" hidden></div>
                <fieldset class="checkout-fulfilment">
                    <legend>How would you like to receive your order?</legend>
                    <label><input type="radio" name="fulfilment" value="delivery"> Delivery</label>
                    <label><input type="radio" name="fulfilment" value="collection"> Pickup</label>
                </fieldset>

                <div class="checkout-field-grid">
                    <div class="checkout-field checkout-field-span">
                        <label for="checkout-name">Full name <span aria-hidden="true">*</span></label>
                        <input id="checkout-name" name="name" type="text" autocomplete="name" maxlength="120" required>
                    </div>
                    <div class="checkout-field checkout-field-span">
                        <label for="checkout-phone">Phone number <span aria-hidden="true">*</span></label>
                        <input id="checkout-phone" name="phone" type="tel" inputmode="tel" autocomplete="tel" maxlength="24" required>
                    </div>
                </div>

                <div id="checkout-delivery-fields" class="checkout-field-grid" hidden>
                    <div class="checkout-field">
                        <label for="checkout-region">Region <span aria-hidden="true">*</span></label>
                        <input id="checkout-region" name="region" type="text" list="checkout-regions" autocomplete="address-level1" maxlength="80" data-delivery-required>
                        <datalist id="checkout-regions">${regionOptions}</datalist>
                    </div>
                    <div class="checkout-field">
                        <label for="checkout-town">City / town <span aria-hidden="true">*</span></label>
                        <input id="checkout-town" name="town" type="text" list="checkout-towns" autocomplete="address-level2" maxlength="100" data-delivery-required>
                        <datalist id="checkout-towns"></datalist>
                    </div>
                    <div class="checkout-field checkout-field-span">
                        <label for="checkout-area">Area / neighbourhood <span aria-hidden="true">*</span></label>
                        <input id="checkout-area" name="area" type="text" autocomplete="address-level3" maxlength="120" data-delivery-required>
                    </div>
                    <div class="checkout-field">
                        <label for="checkout-digital-address">Digital address <span>(optional)</span></label>
                        <input id="checkout-digital-address" name="digitalAddress" type="text" autocomplete="off" maxlength="40">
                    </div>
                    <div class="checkout-field">
                        <label for="checkout-landmark">Landmark <span>(optional)</span></label>
                        <input id="checkout-landmark" name="landmark" type="text" autocomplete="off" maxlength="160">
                    </div>
                    <div class="checkout-field checkout-field-span">
                        <label for="checkout-instructions">Delivery instructions <span>(optional)</span></label>
                        <textarea id="checkout-instructions" name="instructions" rows="2" maxlength="300"></textarea>
                    </div>
                </div>

                <div id="checkout-collection-details" class="checkout-collection-details" hidden>
                    <p id="checkout-pickup-location"><strong>Pickup location:</strong> ${SHOP_COLLECTION_LOCATION}</p>
                    <p id="checkout-pickup-warning" class="checkout-error" role="alert" hidden></p>
                    <p>After your order is confirmed, you have up to five days to collect it.</p>
                </div>

                <div class="checkout-dialog-actions">
                    <button type="button" class="btn btn-ghost" data-checkout-close>Back to cart</button>
                    <button type="submit" class="btn" id="checkout-submit">Continue to WhatsApp</button>
                </div>
            </form>
        </div>`;
}

function normalizeCheckoutPhone(value) {
    const input = String(value || "").trim();
    const digits = input.replace(/\D/g, "");

    if (digits.startsWith("233")) {
        let national = digits.slice(3);
        if (national.startsWith("0")) national = national.slice(1);
        if (/^[235]\d{8}$/.test(national)) return `+233${national}`;
    }

    if (/^0[235]\d{8}$/.test(digits)) return `+233${digits.slice(1)}`;
    if (input.startsWith("+") && digits.length >= 8 && digits.length <= 15 && !digits.startsWith("0")) {
        return `+${digits}`;
    }

    return "";
}

function buildDeliveryAddress(data) {
    const area = String(data.get("area") || "").trim();
    return {
        region: String(data.get("region") || "").trim(),
        town: String(data.get("town") || "").trim(),
        area,
        // The current order RPC requires this legacy key; keep it compatible without another customer field.
        address: area,
        digitalAddress: String(data.get("digitalAddress") || "").trim() || null,
        landmark: String(data.get("landmark") || "").trim() || null,
        instructions: String(data.get("instructions") || "").trim() || null
    };
}

function showCheckoutError(message, field) {
    const error = document.getElementById("checkout-error");
    if (error) {
        error.textContent = message;
        error.hidden = false;
    }
    if (field) {
        field.setAttribute("aria-invalid", "true");
        field.focus();
    }
}

function checkoutMessage(data, fulfilment, phone, order, freeShippingQualified) {
    const customerName = String(data.get("name") || "").trim();
    const lines = [
        "*TECHDISTRICT - NEW ORDER REQUEST*",
        "",
        fulfilment === "delivery"
            ? "Good day, TechDistrict. I would like to place an order for delivery with the following details:"
            : "Good day, TechDistrict. I would like to place an order with the following details:",
        `Order ID: ${order.order_number}`,
        "",
        "*CUSTOMER DETAILS*",
        `Customer: ${customerName}`,
        `Phone: ${phone}`,
        "",
        "*FULFILMENT*",
        `Method: ${fulfilment === "delivery" ? "Delivery" : "Pickup"}`
    ];

    if (fulfilment === "delivery") {
        lines.push(
            "",
            "*DELIVERY ADDRESS*",
            `Region: ${String(data.get("region") || "").trim()}`,
            `City / Town: ${String(data.get("town") || "").trim()}`,
            `Area / Neighbourhood: ${String(data.get("area") || "").trim()}`
        );
        if (data.get("digitalAddress")) lines.push(`Digital address: ${String(data.get("digitalAddress")).trim()}`);
        if (data.get("landmark")) lines.push(`Landmark: ${String(data.get("landmark")).trim()}`);
        if (data.get("instructions")) lines.push(`Delivery instructions: ${String(data.get("instructions")).trim()}`);
    } else {
        lines.push(
            `Pickup location: ${order.collection_location || SHOP_COLLECTION_LOCATION}`,
            "Status: Awaiting order confirmation",
            "Collection policy: Pickup must be completed within five days after order confirmation."
        );
    }

    const items = order.items.map((item, index) => [
        `${index + 1}. ${item.product_name}`,
        `   Quantity: ${item.quantity}`,
        `   Subtotal: ${formatPrice(item.line_total)}`
    ].join("\n")).join("\n\n");

    lines.push("", "*ORDER SUMMARY*", items, "", `*TOTAL: ${formatPrice(order.total_amount)}*`);
    if (fulfilment === "delivery") {
        lines.push(freeShippingQualified
            ? "*DELIVERY: FREE*"
            : "*DELIVERY: Fee applicable. The delivery charge will be communicated after order confirmation.*");
    }
    lines.push("", "Kindly confirm product availability and the order.");
    return lines.join("\n");
}

function initializeCheckoutDialog() {
    if (document.getElementById("checkout-dialog")) return;
    const dialog = document.createElement("dialog");
    dialog.id = "checkout-dialog";
    dialog.className = "checkout-dialog";
    dialog.setAttribute("aria-labelledby", "checkout-title");
    dialog.innerHTML = checkoutDialogMarkup();
    document.body.appendChild(dialog);

    const form = document.getElementById("checkout-form");
    const deliveryFields = document.getElementById("checkout-delivery-fields");
    const regionInput = document.getElementById("checkout-region");
    const townInput = document.getElementById("checkout-town");
    const collectionDetails = document.getElementById("checkout-collection-details");
    const pickupLocationLine = document.getElementById("checkout-pickup-location");
    const pickupWarning = document.getElementById("checkout-pickup-warning");
    const deliveryControls = [...deliveryFields.querySelectorAll("[data-delivery-required]")];
    regionInput.addEventListener("input", () => updateTownSuggestions(regionInput));
    updateTownSuggestions(regionInput);

    let submitting = false;
    let savedOrder = null;
    const requestKeyStorage = "techdistrict-order-idempotency";

    function getRequestKey() {
        try {
            let key = sessionStorage.getItem(requestKeyStorage);
            if (!key) {
                key = crypto.randomUUID();
                sessionStorage.setItem(requestKeyStorage, key);
            }
            return key;
        } catch {
            return crypto.randomUUID();
        }
    }

    function updateSavedOrderUI(order) {
        savedOrder = order;
        const reference = document.getElementById("checkout-order-reference");
        reference.textContent = `Order ${order.order_number} has been saved as pending and unpaid. Retry opening WhatsApp to send the order details.`;
        reference.hidden = false;
        form.querySelectorAll("input, textarea").forEach(field => { field.disabled = true; });
        document.getElementById("checkout-submit").textContent = "Retry WhatsApp";
    }

    function handoffToWhatsApp(url, popup = null) {
        try {
            const target = popup || window.open(url, "_blank");
            if (!target) return false;
            if (popup) target.location.href = url;
            try { target.opener = null; } catch { }
            return true;
        } catch {
            try { popup?.close(); } catch { }
            return false;
        }
    }

    function finishOrderHandoff() {
        savedOrder = null;
        form.querySelectorAll("input, textarea").forEach(field => { field.disabled = false; });
        document.getElementById("checkout-order-reference").hidden = true;
        try { sessionStorage.removeItem(requestKeyStorage); } catch { }
        submitting = false;
        dialog.close();
        openCart(false);
        toast("Order saved. Opening WhatsApp to send the details.", "success");
    }

    function syncFulfilment() {
        const fulfilment = form.querySelector('[name="fulfilment"]:checked')?.value || "";
        const isDelivery = fulfilment === "delivery";
        deliveryFields.hidden = !isDelivery;
        collectionDetails.hidden = fulfilment !== "collection";
        const locations = cartPickupLocations();
        const mixedLocations = locations.length > 1;
        pickupWarning.hidden = !mixedLocations;
        pickupWarning.textContent = mixedLocations
            ? "This cart contains products assigned to different pickup locations. Remove products until all remaining items use the same pickup location, or choose delivery."
            : "";
        pickupLocationLine.textContent = mixedLocations
            ? "Pickup location: multiple locations"
            : `Pickup location: ${locations[0] || SHOP_COLLECTION_LOCATION}`;
        document.getElementById("checkout-submit").disabled = mixedLocations && fulfilment === "collection";
        deliveryControls.forEach(control => {
            control.required = isDelivery;
            control.setAttribute("aria-required", String(isDelivery));
        });
    }

    form.addEventListener("change", event => {
        if (event.target.name === "fulfilment") syncFulfilment();
        event.target.removeAttribute("aria-invalid");
        document.getElementById("checkout-error").hidden = true;
    });

    form.addEventListener("input", event => {
        event.target.removeAttribute("aria-invalid");
        document.getElementById("checkout-error").hidden = true;
    });

    form.addEventListener("submit", async event => {
        event.preventDefault();
        if (submitting) return;
        const submit = document.getElementById("checkout-submit");
        if (savedOrder) {
            submitting = true;
            submit.disabled = true;
            if (handoffToWhatsApp(savedOrder.whatsappURL)) finishOrderHandoff();
            else {
                submitting = false;
                submit.disabled = false;
                showCheckoutError(`Order ${savedOrder.order_number} is saved. Your browser blocked WhatsApp; tap Retry WhatsApp again or allow pop-ups for this site.`);
            }
            return;
        }

        const fulfilment = form.querySelector('[name="fulfilment"]:checked')?.value || "";
        if (!fulfilment) {
            showCheckoutError("Choose delivery or pickup.", form.querySelector('[name="fulfilment"]'));
            return;
        }

        const requiredFields = [
            document.getElementById("checkout-name"),
            document.getElementById("checkout-phone"),
            ...(fulfilment === "delivery" ? deliveryControls : [])
        ];
        const missing = requiredFields.find(field => !field.value.trim());
        if (missing) {
            showCheckoutError("Complete the required fields before continuing.", missing);
            return;
        }

        const phone = normalizeCheckoutPhone(document.getElementById("checkout-phone").value);
        if (!phone) {
            showCheckoutError("Enter a valid Ghanaian number or an international number with country code.", document.getElementById("checkout-phone"));
            return;
        }

        const entries = getCartEntries(Cart.items());
        if (!entries.length) {
            showCheckoutError("Your cart is empty. Add an item before continuing.");
            return;
        }
        if (fulfilment === "collection" && cartPickupLocations().length > 1) {
            showCheckoutError("This cart contains products assigned to different pickup locations. Remove products until they share one location, or choose delivery.");
            return;
        }
        const overStock = entries.find(({ product, qty }) =>
            product.stockQuantity !== undefined && product.stockQuantity !== null &&
            qty > Number(product.stockQuantity)
        );
        if (overStock) {
            const available = Math.max(0, Number(overStock.product.stockQuantity) || 0);
            showCheckoutError(`${overStock.product.name} has only ${available} ${available === 1 ? "unit" : "units"} available. Adjust the cart quantity and try again.`);
            return;
        }

        const freeShippingQualified = qualifiesForFreeShipping(Cart.items());

        if (window.TD_PRODUCTS_SOURCE !== "supabase") {
            showCheckoutError("Live stock could not be verified, so the order was not submitted. Reconnect and reload the catalogue before retrying.");
            return;
        }

        const data = new FormData(form);
        const deliveryAddress = fulfilment === "delivery" ? buildDeliveryAddress(data) : null;

        submitting = true;
        submit.disabled = true;
        submit.textContent = "Saving your order";
        let popup = null;
        try { popup = window.open("about:blank", "_blank"); } catch { }

        try {
            const client = window.TechDistrictSupa?.getClient?.();
            if (!client) throw new Error("The order service is unavailable. Refresh and try again.");
            const { data: order, error } = await client.rpc("place_storefront_order", {
                p_idempotency_key: getRequestKey(),
                p_customer_name: String(data.get("name") || "").trim(),
                p_customer_phone: phone,
                p_fulfilment_method: fulfilment,
                p_delivery_address: deliveryAddress,
                p_items: entries.map(({ product, qty }) => ({ product_id: Number(product.id), quantity: qty }))
            });
            if (error) throw error;
            if (!order?.order_number || !Array.isArray(order.items)) {
                throw new Error("Order confirmation details could not be read. Retry using the same customer and cart details.");
            }

            const message = checkoutMessage(data, fulfilment, phone, order, freeShippingQualified);
            const whatsappURL = `https://wa.me/233553607659?text=${encodeURIComponent(message)}`;
            order.whatsappURL = whatsappURL;
            updateSavedOrderUI(order);
            if (handoffToWhatsApp(whatsappURL, popup)) finishOrderHandoff();
            else {
                submitting = false;
                submit.disabled = false;
                showCheckoutError(`Order ${order.order_number} is saved as pending and unpaid. Your browser blocked WhatsApp; tap Retry WhatsApp again or allow pop-ups for this site.`);
            }
        } catch (error) {
            console.error("[TechDistrict] Order submission failed", error);
            try { popup?.close(); } catch { }
            submitting = false;
            submit.disabled = false;
            submit.textContent = "Continue to WhatsApp";
            const message = /only \d+ unit/i.test(String(error?.message || ""))
                ? String(error.message)
                : "We couldn't save the order. Check your connection and stock, then try again. No order was confirmed as paid.";
            showCheckoutError(message);
        }
    });

    dialog.querySelectorAll("[data-checkout-close]").forEach(button => {
        button.addEventListener("click", () => dialog.close());
    });
    dialog.addEventListener("click", event => {
        if (event.target === dialog) dialog.close();
    });
    dialog.addEventListener("close", () => {
        submitting = false;
        const submit = document.getElementById("checkout-submit");
        submit.disabled = false;
        submit.textContent = savedOrder ? "Retry WhatsApp" : "Continue to WhatsApp";
    });

    syncFulfilment();
}

function openCheckoutDialog() {
    if (Cart.count() === 0) {
        toast("Add at least one item before checking out", "error");
        return;
    }
    initializeCheckoutDialog();
    const dialog = document.getElementById("checkout-dialog");
    dialog.querySelector('[name="fulfilment"]:checked')?.dispatchEvent(new Event("change", { bubbles: true }));
    if (!dialog.querySelector('[name="fulfilment"]:checked')) {
        const locations = cartPickupLocations();
        const warning = document.getElementById("checkout-pickup-warning");
        const location = document.getElementById("checkout-pickup-location");
        warning.hidden = locations.length < 2;
        warning.textContent = locations.length > 1
            ? "This cart contains products assigned to different pickup locations. Remove products until all remaining items use the same pickup location, or choose delivery."
            : "";
        location.textContent = locations.length > 1
            ? "Pickup location: multiple locations"
            : `Pickup location: ${locations[0] || SHOP_COLLECTION_LOCATION}`;
    }
    const error = document.getElementById("checkout-error");
    error.hidden = true;
    error.textContent = "";
    dialog.querySelectorAll('[aria-invalid="true"]').forEach(field => field.removeAttribute("aria-invalid"));
    if (!dialog.open) dialog.showModal();
}

/*-----Fixed Toast Notification System-----*/
const TOAST_ICONS = {
    success: "\u2713",
    error: "!",
    info: "i"
};

function getToastStack() {
    let stack = document.querySelector(".toast-stack");
    if (!stack) {
        stack = document.createElement("div");
        stack.className = "toast-stack";
        stack.setAttribute("aria-live", "polite");
        stack.setAttribute("aria-relevant", "additions");
        document.body.appendChild(stack);
    }
    return stack;
}

function dismissToast(el) {
    if (!el || el.dataset.dismissed === "true") return;
    el.dataset.dismissed = "true";
    clearTimeout(el._timer);
    el.classList.remove("show");
    el.classList.add("toast-leaving");
    const remove = () => el.remove();
    el.addEventListener("transitionend", remove, { once: true });
    setTimeout(remove, 320);
}

/**
 * Displays a stacked, auto-dismissing toast notification.
 * @param {string} message
 * @param {"success"|"error"|"info"|{type?: string, duration?: number}} [options]
 */
function toast(message, options) {
    const opts = typeof options === "string" ? { type: options } : (options || {});
    const type = ["success", "error", "info"].includes(opts.type) ? opts.type : "info";
    const duration = typeof opts.duration === "number" ? opts.duration : (type === "error" ? 2500 : 2000);

    const stack = getToastStack();

    // Prevent clutter on rapid actions by limiting visible stack to 4 items.
    while (stack.children.length >= 4) {
        dismissToast(stack.firstElementChild);
        if (stack.children.length >= 4) stack.firstElementChild.remove();
    }

    const el = document.createElement("div");
    el.className = `toast toast--${type}`;
    el.setAttribute("role", type === "error" ? "alert" : "status");
    el.setAttribute("aria-live", type === "error" ? "assertive" : "polite");

    const badge = document.createElement("span");
    badge.className = "toast-badge";
    badge.setAttribute("aria-hidden", "true");
    badge.textContent = TOAST_ICONS[type];

    const body = document.createElement("div");
    body.className = "toast-body";
    body.textContent = message;

    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "toast-close";
    closeBtn.setAttribute("aria-label", "Dismiss notification");
    closeBtn.textContent = "\u2715";
    closeBtn.addEventListener("click", () => dismissToast(el));

    el.append(badge, body, closeBtn);
    stack.appendChild(el);

    requestAnimationFrame(() => {
        requestAnimationFrame(() => el.classList.add("show"));
    });

    const startTimer = () => {
        clearTimeout(el._timer);
        el._timer = setTimeout(() => dismissToast(el), duration);
    };

    el.addEventListener("mouseenter", () => clearTimeout(el._timer));
    el.addEventListener("mouseleave", startTimer);
    el.addEventListener("focusin", () => clearTimeout(el._timer));
    el.addEventListener("focusout", startTimer);

    startTimer();
    return el;
}

/*-----Navigation & Cart Drawer Helpers-----*/
let lastFocusedBeforeCart = null;

function setNavOpen(open) {
    const navLinks = document.querySelector(".nav-links");
    const toggle = document.querySelector(".nav-toggle");
    if (!navLinks || !toggle) return;
    navLinks.classList.toggle("open", open);
    toggle.setAttribute("aria-expanded", String(open));
    toggle.setAttribute("aria-label", open ? "Close menu" : "Open menu");
}

function openCart(open) {
    const cartEl = document.getElementById("cart");
    if (!cartEl) return;
    const isCurrentlyOpen = document.body.classList.contains("cart-open");
    if (open && !isCurrentlyOpen) {
        lastFocusedBeforeCart = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    }
    document.body.classList.toggle("cart-open", open);
    cartEl.setAttribute("aria-hidden", String(!open));

    if (open) {
        setNavOpen(false);
        const closeBtn = cartEl.querySelector("[data-cart-close]");
        if (closeBtn) closeBtn.focus();
    } else if (isCurrentlyOpen && lastFocusedBeforeCart && document.contains(lastFocusedBeforeCart)) {
        lastFocusedBeforeCart.focus();
        lastFocusedBeforeCart = null;
    }
}

// One click listener for the whole page. It checks what was clicked using data- attributes.
document.addEventListener("click", e => {
    // "Add to cart" button
    const add = e.target.closest("[data-add]");
    if (add) {
        const p = PRODUCTS.find(item => item.id === Number(add.dataset.add));
        if (!p) {
            toast("Unable to add product to cart.", "error");
            return;
        }
        const added = Cart.add(p.id);
        if (!added) {
            const available = p.stockQuantity == null ? 0 : Number(p.stockQuantity);
            toast(available > 0
                ? `Only ${available} ${available === 1 ? "unit" : "units"} of ${p.name} are available.`
                : `${p.name} is out of stock.`, "error");
            return;
        }
        add.classList.remove("is-pulsing");
        void add.offsetWidth;
        add.classList.add("is-pulsing");
        window.setTimeout(() => add.classList.remove("is-pulsing"), 700);
        const label = p.specs && p.specs.Capacity ? `${p.name} (${p.specs.Capacity})` : p.name;
        toast(`${label} added to cart`, "success");
        return;
    }

    // The + and - buttons inside the cart
    const qtyBtn = e.target.closest("[data-qty]");
    if (qtyBtn) {
        const id = Number(qtyBtn.dataset.qty);
        const current = Cart.items()[id] || 0;
        const next = current + Number(qtyBtn.dataset.delta);
        const updated = Cart.setQty(id, next);
        if (!updated && next > 0) {
            const product = PRODUCTS.find(item => item.id === id);
            toast(product ? `Only ${Number(product.stockQuantity) || 0} ${Number(product.stockQuantity) === 1 ? "unit" : "units"} of ${product.name} are available.` : "That quantity is not available.", "error");
        }
        if (next <= 0) {
            const p = PRODUCTS.find(item => item.id === id);
            toast(p ? `${p.name} removed from cart` : "Item removed from cart", "info");
        }
        return;
    }

    // Direct Remove button inside the cart
    const removeBtn = e.target.closest("[data-remove]");
    if (removeBtn) {
        const id = Number(removeBtn.dataset.remove);
        const p = PRODUCTS.find(item => item.id === id);
        Cart.setQty(id, 0);
        toast(p ? `${p.name} removed from cart` : "Item removed from cart", "info");
        return;
    }

    // Open or close the cart drawer
    if (e.target.closest("[data-cart-open]")) {
        openCart(true);
        return;
    }
    if (e.target.closest("[data-cart-close]")) {
        openCart(false);
        return;
    }

    // "Clear cart" button
    if (e.target.closest("[data-clear]")) {
        if (Cart.count() === 0) return toast("Your cart is already empty", "info");
        localStorage.removeItem(CART_KEY);
        renderCart();
        toast("Cart cleared", "info");
        return;
    }

    // Checkout button: collect fulfilment details before opening the same WhatsApp handoff.
    if (e.target.closest("[data-checkout]")) {
        openCheckoutDialog();
        return;
    }

    // Mobile menu
    const toggle = e.target.closest(".nav-toggle");
    if (toggle) {
        const navLinks = document.querySelector(".nav-links");
        if (navLinks) setNavOpen(!navLinks.classList.contains("open"));
        return;
    }

    if (e.target.closest(".nav-links a")) {
        setNavOpen(false);
        return;
    }

    // Close mobile menu when clicking outside the header nav
    if (!e.target.closest(".site-header")) {
        setNavOpen(false);
    }
});

// Pressing Escape closes the cart drawer or mobile nav menu.
document.addEventListener("keydown", e => {
    if (e.key === "Escape") {
        if (document.body.classList.contains("cart-open")) {
            openCart(false);
        } else {
            const navLinks = document.querySelector(".nav-links");
            const wasOpen = navLinks && navLinks.classList.contains("open");
            setNavOpen(false);
            if (wasOpen && navLinks.contains(document.activeElement)) {
                const toggle = document.querySelector(".nav-toggle");
                if (toggle) toggle.focus();
            }
        }
        return;
    }

    // Keyboard arrow navigation inside open mobile nav menu
    const navLinks = document.querySelector(".nav-links.open");
    if (navLinks && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
        const items = [...navLinks.querySelectorAll("a")];
        const idx = items.indexOf(document.activeElement);
        if (idx !== -1 || document.activeElement === document.querySelector(".nav-toggle")) {
            e.preventDefault();
            const next = e.key === "ArrowDown"
                ? items[(idx + 1) % items.length]
                : items[(idx - 1 + items.length) % items.length];
            if (next) next.focus();
        }
    }
});

// Keep the count in sync if the cart changes in another tab.
window.addEventListener("storage", e => {
    if (e.key === CART_KEY) renderCart();
});

window.addEventListener("td:products-updated", renderCart);

document.addEventListener("DOMContentLoaded", async () => {
    await (window.TD_PRODUCTS_READY || Promise.resolve());
    initializeCheckoutDialog();
    const toggle = document.querySelector(".nav-toggle");
    if (toggle && !toggle.hasAttribute("aria-expanded")) {
        toggle.setAttribute("aria-expanded", "false");
    }
    renderCart();
    const year = document.getElementById("year");
    if (year) year.textContent = new Date().getFullYear();
});
