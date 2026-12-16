document.addEventListener("DOMContentLoaded", async () => {
    await (window.TD_PRODUCTS_READY || Promise.resolve());
    const featured = document.getElementById("featured-grid");
    featured.innerHTML = PRODUCTS.filter(p => p.featured).slice(0, 4).map(productCard).join("");


    const CATEGORY_IMAGES = {
        Laptops: "Asus-front.jpeg",
        Bags: "bags-2.jpeg",
        Accessories: "wireless-mouse.jpeg"
    };

    // Build the category cards: a photo, the name, and how many items are inside.
    const cats = document.getElementById("category-grid");
    cats.innerHTML = CATEGORIES.map(cat => {
        const inCat = PRODUCTS.filter(p => p.category === cat);
        const sample = inCat[0];
        const count = inCat.length;
        // Use the photo from the list above, or the first product photo in this category
        const img = CATEGORY_IMAGES[cat] || (inCat.find(p => p.image) || {}).image;
        return `
        <a class="category" href="shop.html?category=${encodeURIComponent(cat)}" style="--h:${sample.hue}">
            ${img ? `<img class="category-img" src="${img}" alt="" loading="lazy" onerror="this.remove()">` : ""}
            <span class="category-name">${cat}</span>
            <span class="category-count">${count} ${count === 1 ? "item" : "items"}</span>
        </a>`;
    }).join("");
});
