// Product page: product.html?id=3 shows one product in large size with multi-angle gallery.


function specsHTML(p) {
    if (!p.specs) return "";

    const preferredOrder = [
        "Processor",
        "Generation",
        "Memory",
        "Storage",
        "Display",
        "Graphics",
        "Keyboard",
        "Wireless",
        "Battery",
        "Audio & Speakers",
        "Camera",
        "Extras",
        "Charger",
        "Condition"
    ];

    const entries = Object.entries(p.specs)
        .filter(([, value]) =>
            value && String(value).trim().toLowerCase() !== "null"
        );

    const orderedEntries = [
        ...preferredOrder
            .map(label => entries.find(([key]) => key === label))
            .filter(Boolean),

        ...entries.filter(([label]) => !preferredOrder.includes(label))
    ];

    const rows = orderedEntries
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
                ${badgeHTML(p)}
            </div>
            ${thumbs}
        </div>`;
}

function setRobotsMeta(content) {
    let robots = document.querySelector('meta[name="robots"]');

    if (!robots) {
        robots = document.createElement("meta");
        robots.name = "robots";
        document.head.appendChild(robots);
    }

    robots.content = content;
}

function updateProductSEO(p) {
    const soldOut = isSoldOut(p);

    // Prevent sold-out products from appearing in search results.
    setRobotsMeta(soldOut ? "noindex, follow" : "index, follow");

    const canonicalURL = `${location.origin}/product.html?id=${p.id}`;

    let canonical = document.querySelector('link[rel="canonical"]');
    if (!canonical) {
        canonical = document.createElement("link");
        canonical.rel = "canonical";
        document.head.appendChild(canonical);
    }
    canonical.href = canonicalURL;

    const description = `Shop ${p.name} at TechDistrict Ghana for ${formatPrice(currentPrice(p))}. ${p.description || ""}`
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 160);

    let metaDescription = document.querySelector('meta[name="description"]');
    if (!metaDescription) {
        metaDescription = document.createElement("meta");
        metaDescription.name = "description";
        document.head.appendChild(metaDescription);
    }
    metaDescription.content = description;

    const images = (Array.isArray(p.images) && p.images.length
        ? p.images
        : [p.image]
    ).filter(Boolean).map(src => new URL(src, location.origin).href);

    const productSchema = {
        "@context": "https://schema.org",
        "@type": "Product",
        "name": p.name,
        "description": p.description || "",
        "image": images,
        "url": canonicalURL,
        "offers": {
            "@type": "Offer",
            "priceCurrency": "GHS",
            "price": Number(currentPrice(p)).toFixed(2),
            "availability": soldOut
                ? "https://schema.org/OutOfStock"
                : "https://schema.org/InStock",
            "url": canonicalURL
        }
    };

    if (p.brand) {
        productSchema.brand = {
            "@type": "Brand",
            "name": p.brand
        };
    }

    let schema = document.getElementById("product-schema");
    if (!schema) {
        schema = document.createElement("script");
        schema.id = "product-schema";
        schema.type = "application/ld+json";
        document.head.appendChild(schema);
    }

    schema.textContent = JSON.stringify(productSchema);
}

document.addEventListener("DOMContentLoaded", async () => {
    await (window.TD_PRODUCTS_READY || Promise.resolve());
    const root = document.getElementById("product-detail");
    const stickyBar = document.getElementById("product-sticky-bar");

    const params = new URLSearchParams(location.search);
    const id = Number(params.get("id"));
    const p = PRODUCTS.find(item => item.id === id);

    if (!p) {
        document.title = "Product Not Found — TechDistrict";
        setRobotsMeta("noindex, follow");

        if (stickyBar) stickyBar.hidden = true;

        root.innerHTML = `
        <div class="not-found">
            <h1>Product not found</h1>
            <p class="lead">We couldn't find that product. It may have been removed.</p>
            <a href="shop.html" class="btn">Back to the shop</a>
        </div>`;
        return;
    }

    updateProductSEO(p);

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
            ${addButtonHTML(p, "btn product-cta")}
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
            ${addButtonHTML(p, "btn btn-small")}`;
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
