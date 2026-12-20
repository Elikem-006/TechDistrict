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
        "Ports",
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
            `<tr><th scope="row">${escapeHTML(label)}</th><td>${escapeHTML(value)}</td></tr>`
        ).join("");

    if (!rows) return "";

    return `
        <section class="product-specs-disclosure" aria-labelledby="product-specs-title">
            <h2 class="specs-title" id="product-specs-title">Specifications</h2>
            <table class="specs"><tbody>${rows}</tbody></table>
        </section>`;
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
                    data-gallery-src="${escapeHTML(src)}"
                    aria-label="View photo ${idx + 1} of ${escapeHTML(p.name)}"
                    aria-pressed="${idx === 0}">
                    <img src="${escapeHTML(src)}" alt="" loading="lazy">
                </button>`).join("")}
           </div>
           <div class="gallery-controls" role="group" aria-label="Product image navigation">
                <button type="button" class="gallery-arrow" data-gallery-step="-1" aria-label="Previous image">‹</button>
                <div class="gallery-dots">${galleryImages.map((_, idx) => `<button type="button" class="gallery-dot${idx === 0 ? " active" : ""}" data-gallery-index="${idx}" aria-label="Show image ${idx + 1} of ${galleryImages.length}" aria-current="${idx === 0 ? "true" : "false"}"></button>`).join("")}</div>
                <button type="button" class="gallery-arrow" data-gallery-step="1" aria-label="Next image">›</button>
           </div>`
        : "";

    return `
        <div class="product-gallery">
            <div class="product-media" id="product-media" role="group" aria-label="Product images" tabindex="0">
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
    const earlyRoot = document.getElementById("product-detail");
    earlyRoot.setAttribute("aria-busy", "true");
    earlyRoot.innerHTML = '<div class="product-skeleton-media skeleton" aria-hidden="true"></div><div class="product-skeleton-info" aria-hidden="true"><div class="skeleton skeleton-line is-short"></div><div class="skeleton skeleton-line"></div><div class="skeleton skeleton-line is-short"></div><div class="skeleton skeleton-line"></div><div class="skeleton skeleton-line"></div></div>';
    try {
        await (window.TD_PRODUCTS_READY || Promise.resolve());
    } catch (error) {
        console.warn("[TechDistrict] Catalogue load failed.", error);
    }
    const root = document.getElementById("product-detail");
    const stickyBar = document.getElementById("product-sticky-bar");

    const params = new URLSearchParams(location.search);
    const id = Number(params.get("id"));
    const p = PRODUCTS.find(item => item.id === id);

    if (!p && window.TD_PRODUCTS_STATUS !== "ready" && window.TD_PRODUCTS_STATUS !== "empty") {
        root.setAttribute("aria-busy", "false");
        root.innerHTML = catalogueStatusMarkup();
        const retry = root.querySelector("[data-retry-catalogue]");
        retry?.addEventListener("click", async () => {
            retry.disabled = true;
            retry.textContent = "Retrying…";
            try {
                await window.TD_RETRY_PRODUCTS();
                window.location.reload();
            } catch {
                retry.disabled = false;
                retry.textContent = "Retry";
            }
        }, { once: true });
        if (stickyBar) stickyBar.hidden = true;
        return;
    }

    if (!p) {
        document.title = "Product Not Found — TechDistrict";
        setRobotsMeta("noindex, follow");

        if (stickyBar) stickyBar.hidden = true;

        root.setAttribute("aria-busy", "false");
        root.innerHTML = `
        <div class="not-found">
            <h1>Product not found</h1>
            <p class="lead">We couldn't find that product. It may have been removed.</p>
            <a href="shop.html" class="btn">Back to the shop</a>
        </div>`;
        return;
    }

    try {
        const saved = JSON.parse(localStorage.getItem("techdistrict-recently-viewed") || "[]");
        const ids = Array.isArray(saved) ? saved.map(Number).filter(Number.isFinite) : [];
        localStorage.setItem("techdistrict-recently-viewed", JSON.stringify([p.id, ...ids.filter(id => id !== p.id)].slice(0, 8)));
    } catch { }

    updateProductSEO(p);

    document.title = `${p.name} — TechDistrict`;

    const deliveryHint = p.category === "Laptops"
        ? "Free delivery in Accra when paired with any bag or accessory."
        : "Pairs with any laptop to unlock free delivery in Accra.";

    root.innerHTML = `
        ${galleryHTML(p)}
        <div class="product-info">
            <a href="shop.html?category=${encodeURIComponent(p.category)}" class="link">&larr; ${escapeHTML(p.category)}</a>
            <h1>${escapeHTML(p.name)}</h1>
            <p class="product-price">${priceHTML(p)}</p>
            ${stockQuantityHTML(p)}
            <p class="product-desc">${escapeHTML(p.description)}</p>
            ${addButtonHTML(p, "btn product-cta")}
            <p class="product-delivery-note">${deliveryHint}</p>
            ${specsHTML(p)}
        </div>`;
    root.setAttribute("aria-busy", "false");
    root.classList.add("fade-in");

    const viewedIds = (() => {
        try {
            const saved = JSON.parse(localStorage.getItem("techdistrict-recently-viewed") || "[]");
            return Array.isArray(saved) ? saved.map(Number).filter(Number.isFinite) : [];
        } catch { return []; }
    })();
    const viewed = viewedIds.filter(id => id !== p.id).map(id => PRODUCTS.find(item => item.id === id))
        .filter(item => item && item.isAvailable !== false);
    const recentlyViewed = document.getElementById("product-recently-viewed");
    if (viewed.length && recentlyViewed) {
        recentlyViewed.hidden = false;
        document.getElementById("product-recently-viewed-grid").innerHTML = viewed.slice(0, 4).map(productCard).join("");
    }

    if (stickyBar) {
        const capacity = p.specs && p.specs.Capacity ? ` (${p.specs.Capacity})` : "";
        stickyBar.hidden = false;
        stickyBar.innerHTML = `
            <div class="product-sticky-info">
                <span class="product-sticky-name">${escapeHTML(p.name)}${escapeHTML(capacity)}</span>
                <span class="product-sticky-price">${formatPrice(currentPrice(p))}</span>
            </div>
            ${addButtonHTML(p, "btn btn-small")}`;
    }

    window.addEventListener("td:products-updated", () => {
        const current = PRODUCTS.find(item => item.id === p.id);
        if (!current) return;

        const stockMarkup = stockQuantityHTML(current);
        const stockNode = root.querySelector(".product-info > .stock-availability");
        if (stockMarkup && stockNode) stockNode.outerHTML = stockMarkup;
        else if (stockMarkup) root.querySelector(".product-price")?.insertAdjacentHTML("afterend", stockMarkup);
        else stockNode?.remove();

        const mainButton = root.querySelector(".product-info .product-cta");
        if (mainButton) mainButton.outerHTML = addButtonHTML(current, "btn product-cta");
        const stickyButton = stickyBar?.querySelector("button");
        if (stickyButton) stickyButton.outerHTML = addButtonHTML(current, "btn btn-small");

        const media = root.querySelector("#product-media");
        media?.querySelector(".sale-tag")?.remove();
        if (media) media.insertAdjacentHTML("beforeend", badgeHTML(current));

        const currentViewed = viewedIds.filter(id => id !== p.id)
            .map(id => PRODUCTS.find(item => item.id === id))
            .filter(item => item && item.isAvailable !== false);
        if (currentViewed.length && recentlyViewed) {
            recentlyViewed.hidden = false;
            document.getElementById("product-recently-viewed-grid").innerHTML = currentViewed.slice(0, 4).map(productCard).join("");
        } else if (recentlyViewed) {
            recentlyViewed.hidden = true;
        }
    });

    const galleryImages = Array.isArray(p.images) && p.images.length ? p.images : [p.image].filter(Boolean);
    let activeIndex = Math.max(0, galleryImages.indexOf(galleryImages[0]));

    function showImage(index) {
        if (galleryImages.length < 2) return;
        activeIndex = (index + galleryImages.length) % galleryImages.length;
        const media = document.getElementById("product-media");
        if (!media) return;
        let img = media.querySelector("img");
        if (!img) {
            media.insertAdjacentHTML("afterbegin", productMedia(p, galleryImages[activeIndex]));
            img = media.querySelector("img");
            media.querySelector(".placeholder")?.remove();
        }
        if (img) img.src = galleryImages[activeIndex];

        root.querySelectorAll("[data-gallery-src]").forEach((button, idx) => {
            const active = idx === activeIndex;
            button.classList.toggle("active", active);
            button.setAttribute("aria-pressed", String(active));
        });
        root.querySelectorAll("[data-gallery-index]").forEach((button, idx) => {
            const active = idx === activeIndex;
            button.classList.toggle("active", active);
            button.setAttribute("aria-current", String(active));
        });
    }

    root.addEventListener("click", e => {
        const step = e.target.closest("[data-gallery-step]");
        const dot = e.target.closest("[data-gallery-index]");
        const thumb = e.target.closest("[data-gallery-src]");
        if (thumb) showImage(galleryImages.indexOf(thumb.dataset.gallerySrc));
        else if (dot) showImage(Number(dot.dataset.galleryIndex));
        else if (step) showImage(activeIndex + Number(step.dataset.galleryStep));
    });

    const media = document.getElementById("product-media");
    let touchStart = null;
    media?.addEventListener("keydown", e => {
        if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
        e.preventDefault();
        showImage(activeIndex + (e.key === "ArrowRight" ? 1 : -1));
    });
    media?.addEventListener("touchstart", e => { touchStart = e.changedTouches[0].clientX; }, { passive: true });
    media?.addEventListener("touchend", e => {
        if (touchStart === null) return;
        const distance = e.changedTouches[0].clientX - touchStart;
        if (Math.abs(distance) >= 45) showImage(activeIndex + (distance < 0 ? 1 : -1));
        touchStart = null;
    }, { passive: true });
    media?.addEventListener("touchcancel", () => { touchStart = null; }, { passive: true });
});
