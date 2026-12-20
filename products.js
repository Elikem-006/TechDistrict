// Product records are loaded from Supabase by storefront-data.js.
let PRODUCTS = [];

function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, character => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    })[character]);
}

function catalogueStatusMarkup() {
    if (window.TD_PRODUCTS_STATUS === "empty") {
        return '<p class="no-results">There are no products available right now.</p>';
    }
    return '<div class="no-results" role="alert"><p>We could not load the product catalogue. Check your connection and try again.</p><button type="button" class="btn btn-small" data-retry-catalogue>Retry</button></div>';
}

function bindCatalogueRetry(root) {
    root.querySelectorAll("[data-retry-catalogue]").forEach(button => {
        button.addEventListener("click", async () => {
            button.disabled = true;
            button.textContent = "Retrying…";
            try {
                await window.TD_RETRY_PRODUCTS();
            } finally {
                button.disabled = false;
            }
        }, { once: true });
    });
}

// Categories follow the products loaded from Supabase.
let CATEGORIES = [];

// Turns a number into money text, e.g. 9000 becomes "GHS 9,000.00".
function formatPrice(n) {
    return "GHS " + Number(n).toLocaleString("en-US", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    });
}

// The price a customer actually pays: the sale price if there is one.
function currentPrice(p) {
    return p.salePrice ?? p.price;
}

// Price markup: sale price in accent colour with the old price crossed out.
function priceHTML(p) {
    if (p.salePrice) {
        return `<span class="price price-sale">${formatPrice(p.salePrice)}</span>
                <s class="price-old">${formatPrice(p.price)}</s>`;
    }
    return `<span class="price">${formatPrice(p.price)}</span>`;
}

// Builds the image area for a product.
function productMedia(p, imgSrc = p.image) {
    if (imgSrc) {
        return `<img src="${escapeHTML(imgSrc)}" alt="${escapeHTML(p.name)}" loading="lazy" data-hue="${Number(p.hue) || 0}" data-initial="${escapeHTML(p.name.charAt(0))}">`;
    }
    return `<div class="placeholder" style="--h:${Number(p.hue) || 0}" aria-hidden="true">${escapeHTML(p.name.charAt(0))}</div>`;
}

// Out-of-stock helpers: a product is sold out when its stock is exactly 0.
function isSoldOut(p) {
    return p.stockQuantity !== undefined && p.stockQuantity !== null && Number(p.stockQuantity) === 0;
}

function stockQuantityLabel(p) {
    if (p.stockQuantity === undefined || p.stockQuantity === null || !Number.isFinite(Number(p.stockQuantity))) {
        return "";
    }
    const quantity = Math.max(0, Number(p.stockQuantity));
    if (quantity === 0) return "Out of stock";
    const threshold = Number(window.TD_LOW_STOCK_THRESHOLD);
    return quantity <= (Number.isInteger(threshold) && threshold >= 0 ? threshold : 3)
        ? `${quantity} left in stock`
        : `${quantity} in stock`;
}

function stockQuantityHTML(p) {
    const label = stockQuantityLabel(p);
    if (!label) return "";
    const threshold = Number(window.TD_LOW_STOCK_THRESHOLD);
    const lowStock = Number(p.stockQuantity) > 0 && Number(p.stockQuantity) <=
        (Number.isInteger(threshold) && threshold >= 0 ? threshold : 3);
    return `<span class="stock-availability${lowStock ? " is-low" : ""}" aria-label="Stock: ${label}">${label}</span>`;
}

// Corner badge: "Out of stock" wins over "Sale".
function badgeHTML(p) {
    if (isSoldOut(p)) return `<span class="sale-tag stock-tag">Out of stock</span>`;
    return p.salePrice ? `<span class="sale-tag">Sale</span>` : "";
}

// Add to cart button, or a disabled "Out of stock" button.
function addButtonHTML(p, cls) {
    if (isSoldOut(p)) {
        return `<button type="button" class="${cls}" disabled aria-disabled="true">Out of stock</button>`;
    }
    return `<button type="button" class="${cls}" data-add="${p.id}">Add to cart</button>`;
}
// Builds the HTML for product card
function productCard(p) {
    const specBadge = p.specs && p.specs.Capacity
        ? `<span class="card-spec">${escapeHTML(p.specs.Capacity)}</span>`
        : "";
    return `
    <article class="card">
        <a class="card-media" href="product.html?id=${Number(p.id)}" aria-label="View ${escapeHTML(p.name)}">
            ${productMedia(p)}
            ${badgeHTML(p)}
        </a>
        <div class="card-body">
            <div class="card-meta">
                <p class="card-cat">${escapeHTML(p.category)}</p>
                ${specBadge}
            </div>
            <h3 class="card-title"><a href="product.html?id=${Number(p.id)}">${escapeHTML(p.name)}</a></h3>
            <p class="card-desc">${escapeHTML(p.description)}</p>
            <div class="card-foot">
                <div class="card-price-stock">
                    <span class="price-wrap">${priceHTML(p)}</span>
                    ${stockQuantityHTML(p)}
                </div>
                ${addButtonHTML(p, "btn btn-small")}
            </div>
        </div>
    </article>`;
}

// Use the product initial when its image fails to load.
document.addEventListener("error", e => {
    const img = e.target;
    if (!(img instanceof HTMLImageElement) || !img.dataset.initial) return;
    const ph = document.createElement("div");
    ph.className = "placeholder";
    ph.style.setProperty("--h", img.dataset.hue);
    ph.setAttribute("aria-hidden", "true");
    ph.textContent = img.dataset.initial;
    img.replaceWith(ph);
}, true);
