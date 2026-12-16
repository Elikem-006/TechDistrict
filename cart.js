// Shared cart logic: stored in localStorage so it persists across pages.
const CART_KEY = "techdistrict-cart";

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
        if (target && isSoldOut(target)) return;
        const items = this.items();
        items[id] = (items[id] || 0) + 1;
        this.save(items);
    },
    // Changes the quantity. If it goes to 0 the product is removed.
    setQty(id, qty) {
        const items = this.items();
        const next = Math.floor(Number(qty));
        if (!Number.isFinite(next) || next <= 0) delete items[id];
        else items[id] = next;
        this.save(items);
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
        const capacity = p.specs && p.specs.Capacity ? ` (${p.specs.Capacity})` : "";
        return `
        <li class="cart-item">
            <div class="cart-thumb">${productMedia(p)}</div>
            <div class="cart-info">
                <a class="cart-item-link" href="product.html?id=${p.id}">${p.name}${capacity}</a>
                <span>${formatPrice(currentPrice(p))}</span>
            </div>
            <div class="cart-controls">
                <div class="qty">
                    <button type="button" aria-label="Decrease quantity of ${p.name}" data-qty="${p.id}" data-delta="-1">&minus;</button>
                    <span aria-label="Quantity">${qty}</span>
                    <button type="button" aria-label="Increase quantity of ${p.name}" data-qty="${p.id}" data-delta="1">+</button>
                </div>
                <button type="button" class="cart-remove" data-remove="${p.id}" aria-label="Remove ${p.name} from cart">Remove</button>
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
    const duration = typeof opts.duration === "number" ? opts.duration : 3000;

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
        Cart.add(p.id);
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
        Cart.setQty(id, next);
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

    // Checkout button: builds a WhatsApp message with the order and opens it
    if (e.target.closest("[data-checkout]")) {
        const items = Cart.items();

        if (Cart.count() === 0) return toast("Add at least one item before checking out", "error");

        const entries = getCartEntries(items);
        if (entries.length === 0) return toast("Your cart is empty", "error");

        const total = entries.reduce(
            (sum, e) => sum + currentPrice(e.product) * e.qty,
            0
        );

        const orderDetails = entries.map(({ product, qty }, index) => {
            const capacity = product.specs && product.specs.Capacity ? ` (${product.specs.Capacity})` : "";
            return [
                `${index + 1}. ${product.name}${capacity}`,
                `Quantity: ${qty}`,
                `Subtotal: ${formatPrice(currentPrice(product) * qty)}`
            ].join("\n");
        }).join("\n\n");

        const qualifies = qualifiesForFreeShipping(items);

        const deliveryMessage = qualifies
            ? "Free delivery in Accra: QUALIFIED"
            : "Free delivery in Accra: NOT QUALIFIED";

        const message = [
            "Hello TechDistrict! I'd like to order:",
            "",
            orderDetails,
            "",
            `Total: ${formatPrice(total)}`,
            deliveryMessage,
            "",
            "Please confirm availability."
        ].join("\n");

        const whatsappURL = `https://wa.me/233553607659?text=${encodeURIComponent(message)}`;

        window.open(whatsappURL, "_blank", "noopener,noreferrer");
        openCart(false);
        toast("Opening WhatsApp to complete your order", "success");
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

document.addEventListener("DOMContentLoaded", async () => {
    await (window.TD_PRODUCTS_READY || Promise.resolve());
    const toggle = document.querySelector(".nav-toggle");
    if (toggle && !toggle.hasAttribute("aria-expanded")) {
        toggle.setAttribute("aria-expanded", "false");
    }
    renderCart();
    const year = document.getElementById("year");
    if (year) year.textContent = new Date().getFullYear();
});
