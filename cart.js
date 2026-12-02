// Shared cart logic: stored in localStorage so it persists across pages.
const CART_KEY = "techdistrict-cart";

// Free delivery rule: the cart needs at least one laptop AND one bag or accessory.
function qualifiesForFreeShipping(items) {
    const products = Object.entries(items)
        .filter(([id, qty]) => qty > 0)
        .map(([id]) => PRODUCTS.find(p => p.id === Number(id)))
        .filter(Boolean);

    // Is there a laptop in the cart?
    const hasLaptop = products.some(p => p.category === "Laptops");
    // Is there a bag or an accessory in the cart?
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
            return data && typeof data === "object" ? data : {};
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
        const items = this.items();
        items[id] = (items[id] || 0) + 1;
        this.save(items);
    },
    // Changes the quantity. If it goes to 0 the product is removed.
    setQty(id, qty) {
        const items = this.items();
        if (qty <= 0) delete items[id];
        else items[id] = qty;
        this.save(items);
    },
    count() {
        // Only count products that still exist in the catalogue.
        return Object.entries(this.items())
            .filter(([id]) => PRODUCTS.some(p => p.id === Number(id)))
            .reduce((total, [, qty]) => total + qty, 0);
    },
};



// Redraws the cart
function renderCart() {
    const items = Cart.items();
    document.querySelectorAll("[data-cart-count]").forEach(el => {
        el.textContent = Cart.count();
    });
    const list = document.getElementById("cart-items");
    const totalEl = document.getElementById("cart-total");

    if (!list) return;

    const entries = Object.entries(items)
        .map(([id, qty]) => ({
            product: PRODUCTS.find(p => p.id === Number(id)),
            qty
        }))
        .filter(e => e.product);

    // Nothing in the cart: show a message and a zero total.
    if (entries.length === 0) {
        list.innerHTML = `<li class="cart-empty">Your cart is empty.</li>`;
        totalEl.textContent = formatPrice(0);
        return;
    }

    // Build one row for each product in the cart.
    list.innerHTML = entries.map(({ product: p, qty }) => `
        <li class="cart-item">
            <div class="cart-thumb">${productMedia(p)}</div>
            <div class="cart-info">
                <strong>${p.name}</strong>
                <span>${formatPrice(currentPrice(p))}</span>
            </div>
            <div class="qty">
                <button aria-label="Decrease" data-qty="${p.id}" data-delta="-1">-</button>
                <span>${qty}</span>
                <button aria-label="Increase" data-qty="${p.id}" data-delta="1">+</button>
            </div>
        </li>`
    ).join("");

    // Total = price x quantity for every item, added together.
    const total = entries.reduce((sum, e) => sum + currentPrice(e.product) * e.qty, 0);
    totalEl.textContent = formatPrice(total);
}

// Shows a small message at the bottom of the screen for a moment.
function toast(message) {
    let el = document.querySelector(".toast");
    if (!el) {
        el = document.createElement("div");
        el.className = "toast";
        el.setAttribute("role", "status");
        document.body.appendChild(el);
    }
    el.textContent = message;
    el.classList.add("show");
    clearTimeout(el._t);
    el._t = setTimeout(() => el.classList.remove("show"), 1800);
}

// One click listener for the whole page. It checks what was clicked using the data- attributes.
document.addEventListener("click", e => {
    // "Add to cart" button
    const add = e.target.closest("[data-add]");
    if (add) {
        const p = PRODUCTS.find(p => p.id === Number(add.dataset.add));
        if (!p) return;
        Cart.add(p.id);
        toast(`${p.name} added to cart`);
        return;
    }
    // The + and - buttons inside the cart
    const qtyBtn = e.target.closest("[data-qty]");
    if (qtyBtn) {
        const id = Number(qtyBtn.dataset.qty);
        const current = Cart.items()[id] || 0;
        Cart.setQty(id, current + Number(qtyBtn.dataset.delta));
        return;
    }
    // Open or close the cart drawer
    if (e.target.closest("[data-cart-open]")) openCart(true);
    if (e.target.closest("[data-cart-close]")) openCart(false);
    // "Clear cart" button
    if (e.target.closest("[data-clear]")) {
        if (Cart.count() === 0) return toast("Your cart is already empty");
        localStorage.removeItem(CART_KEY);
        renderCart();
        toast("Cart cleared");
    }
    // Checkout button: builds a WhatsApp message with the order and opens it
    if (e.target.closest("[data-checkout]")) {
        const items = Cart.items();

        if (Cart.count() === 0) return toast("Your cart is empty");

        const entries = Object.entries(items)
            .map(([id, qty]) => ({
                product: PRODUCTS.find(p => p.id === Number(id)),
                qty
            }))
            .filter(e => e.product);

        //total price 
        const total = entries.reduce(
            (sum, e) => sum + currentPrice(e.product) * e.qty,
            0
        );

        // One block of text per product: name, quantity and subtotal
        const orderDetails = entries.map(({ product, qty }, index) =>
            [
                `${index + 1}. ${product.name}`,
                `Quantity: ${qty}`,
                `Subtotal: ${formatPrice(currentPrice(product) * qty)}`
            ].join("\n")
        ).join("\n\n");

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

        // send message
        const whatsappURL = `https://wa.me/233553607659?text=${encodeURIComponent(message)}`;

        window.open(whatsappURL, "_blank");
        openCart(false);
    }

    // Mobile menu
    const toggle = e.target.closest(".nav-toggle");
    if (toggle) {
        const isOpen = document.querySelector(".nav-links").classList.toggle("open");
        toggle.setAttribute("aria-expanded", String(isOpen));
    } else if (e.target.closest(".nav-links a")) {
        document.querySelector(".nav-links").classList.remove("open");
    }
});

// Pressing Escape closes the cart.
document.addEventListener("keydown", e => {
    if (e.key === "Escape") openCart(false);
});

// Shows or hidesthe cart drawer. aria-hidden helps screen readers.
function openCart(open) {
    document.body.classList.toggle("cart-open", open);
    document.getElementById("cart").setAttribute("aria-hidden", String(!open));
}

// Keep the count in sync if the cart changes in another tab.
window.addEventListener("storage", e => {
    if (e.key === CART_KEY) renderCart();
});

document.addEventListener("DOMContentLoaded", () => {
    renderCart();
    const year = document.getElementById("year");
    if (year) year.textContent = new Date().getFullYear();
});