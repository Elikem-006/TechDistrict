document.addEventListener("DOMContentLoaded", async () => {
    const featured = document.getElementById("featured-grid");
    const cats = document.getElementById("category-grid");
    const cardSkeleton = '<article class="card skeleton-card" aria-hidden="true"><div class="card-media skeleton"></div><div class="card-body"><div class="skeleton skeleton-line"></div><div class="skeleton skeleton-line is-short"></div><div class="skeleton skeleton-line"></div></div></article>';
    if (featured) {
        featured.setAttribute("aria-busy", "true");
        featured.innerHTML = Array.from({ length: 4 }, () => cardSkeleton).join("");
    }
    if (cats) {
        cats.setAttribute("aria-busy", "true");
        cats.innerHTML = Array.from({ length: 3 }, () => '<div class="category skeleton" aria-hidden="true"></div>').join("");
    }
    try {
        await (window.TD_PRODUCTS_READY || Promise.resolve());
    } catch (error) {
        console.warn("[TechDistrict] Catalogue load failed.", error);
    }
    const CATEGORY_IMAGES = {
        Laptops: "Asus-front.jpeg",
        Bags: "bags-2.jpeg",
        Accessories: "wireless-mouse.jpeg"
    };

    function renderHomeProducts() {
        const updated = PRODUCTS
                .filter(p => p.featured)
                .sort((a, b) => b.id - a.id)
                .slice(0, 4);
        featured.innerHTML = updated.length
            ? updated.map(productCard).join("")
            : catalogueStatusMarkup();
        bindCatalogueRetry(featured);
        cats.innerHTML = CATEGORIES.length ? CATEGORIES.map(cat => {
            const inCat = PRODUCTS.filter(p => p.category === cat);
            const sample = inCat[0];
            const count = inCat.length;
            const img = CATEGORY_IMAGES[cat] || (inCat.find(p => p.image) || {}).image;
            return `
            <a class="category" href="shop.html?category=${encodeURIComponent(cat)}" style="--h:${Number(sample.hue) || 0}">
                ${img ? `<img class="category-img" src="${escapeHTML(img)}" alt="" loading="lazy" onerror="this.remove()">` : ""}
                <span class="category-name">${escapeHTML(cat)}</span>
                <span class="category-count">${count} ${count === 1 ? "item" : "items"}</span>
            </a>`;
        }).join("") : catalogueStatusMarkup();
        bindCatalogueRetry(cats);
        featured.setAttribute("aria-busy", "false");
        cats.setAttribute("aria-busy", "false");
    }

    renderHomeProducts();
    featured.classList.add("fade-in");
    cats.classList.add("fade-in");
    window.addEventListener("td:products-updated", renderHomeProducts);

    window.addEventListener("td:products-load-error", () => {
        featured.innerHTML = catalogueStatusMarkup();
        cats.innerHTML = catalogueStatusMarkup();
        bindCatalogueRetry(featured);
        bindCatalogueRetry(cats);
    });
});
