// Product page: product.html?id=3 shows one product in large size with multi-angle gallery.

function specsHTML(p) {
    if (!p.specs) return "";
    const rows = Object.entries(p.specs)
        .filter(([, value]) => value && String(value).trim().toLowerCase() !== "null")
        .map(([label, value]) =>
            `<tr><th scope="row">${label}</th><td>${value}</td></tr>`
        ).join("");
    if (!rows) return "";
    return `
        <h2 class="specs-title">Specifications</h2>
        <table class="specs"><tbody>${rows}</tbody></table>`;
}

function galleryHTML(p) {
    const galleryImages = Array.isArray(p.images) && p.images.length > 0
        ? p.images
        : (p.image ? [p.image] : []);

    const primary = galleryImages[0] || "";
    const thumbs = galleryImages.length > 1
        ? `<div class="product-thumbs" role="group" aria-label="Product angle photos">
            ${galleryImages.map((src, idx) => `
                <button type="button" class="product-thumb${idx === 0 ? " active" : ""}"
                    data-gallery-src="${src}"
                    aria-label="View photo ${idx + 1} of ${p.name}"
                    aria-pressed="${idx === 0}">
                    <img src="${src}" alt="" loading="lazy">
                </button>`).join("")}
           </div>`
        : "";

    return `
        <div class="product-gallery">
            <div class="product-media" id="product-media">
                ${productMedia(p, primary)}
                ${p.salePrice ? `<span class="sale-tag">Sale</span>` : ""}
            </div>
            ${thumbs}
        </div>`;
}

document.addEventListener("DOMContentLoaded", async () => {
    await (window.TD_PRODUCTS_READY || Promise.resolve());
    const root = document.getElementById("product-detail");
    const stickyBar = document.getElementById("product-sticky-bar");

    const params = new URLSearchParams(location.search);
    const id = Number(params.get("id"));
    const p = PRODUCTS.find(item => item.id === id);

    if (!p) {
        if (stickyBar) stickyBar.hidden = true;
        root.innerHTML = `
            <div class="not-found">
                <h1>Product not found</h1>
                <p class="lead">We couldn't find that product. It may have been removed.</p>
                <a href="shop.html" class="btn">Back to the shop</a>
            </div>`;
        return;
    }

    document.title = `${p.name} — TechDistrict`;

    const deliveryHint = p.category === "Laptops"
        ? "Free delivery in Accra when paired with any bag or accessory."
        : "Pairs with any laptop to unlock free delivery in Accra.";

    root.innerHTML = `
        ${galleryHTML(p)}
        <div class="product-info">
            <a href="shop.html?category=${encodeURIComponent(p.category)}" class="link">&larr; ${p.category}</a>
            <h1>${p.name}</h1>
            <p class="product-price">${priceHTML(p)}</p>
            <p class="product-desc">${p.description}</p>
            <button type="button" class="btn product-cta" data-add="${p.id}">Add to cart</button>
            <p class="product-delivery-note">${deliveryHint}</p>
            ${specsHTML(p)}
        </div>`;

    if (stickyBar) {
        const capacity = p.specs && p.specs.Capacity ? ` (${p.specs.Capacity})` : "";
        stickyBar.hidden = false;
        stickyBar.innerHTML = `
            <div class="product-sticky-info">
                <span class="product-sticky-name">${p.name}${capacity}</span>
                <span class="product-sticky-price">${formatPrice(currentPrice(p))}</span>
            </div>
            <button type="button" class="btn btn-small" data-add="${p.id}">Add to cart</button>`;
    }

    // Switch main photo when user selects a thumbnail
    root.addEventListener("click", e => {
        const thumb = e.target.closest("[data-gallery-src]");
        if (!thumb) return;
        const src = thumb.dataset.gallerySrc;
        const media = document.getElementById("product-media");
        if (!media) return;

        let img = media.querySelector("img");
        if (img) {
            img.src = src;
        } else {
            media.insertAdjacentHTML("afterbegin", productMedia(p, src));
            const ph = media.querySelector(".placeholder");
            if (ph) ph.remove();
        }

        root.querySelectorAll("[data-gallery-src]").forEach(btn => {
            const active = btn === thumb;
            btn.classList.toggle("active", active);
            btn.setAttribute("aria-pressed", String(active));
        });
    });
});
