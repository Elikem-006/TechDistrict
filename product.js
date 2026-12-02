// Product page: product.html?id=3 shows one product in large size.

// specifications table from a product's `specs` list.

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

document.addEventListener("DOMContentLoaded", () => {
    const root = document.getElementById("product-detail");

    const params = new URLSearchParams(location.search);
    const id = Number(params.get("id"));
    const p = PRODUCTS.find(item => item.id === id);


    if (!p) {
        root.innerHTML = `
            <div class="not-found">
                <h1>Product not found</h1>
                <p class="lead">We couldn't find that product. It may have been removed.</p>
                <a href="shop.html" class="btn">Back to the shop</a>
            </div>`;
        return;
    }

    document.title = `${p.name} — TechDistrict`;


    root.innerHTML = `
        <div class="product-media">
            ${productMedia(p)}
            ${p.salePrice ? `<span class="sale-tag">Sale</span>` : ""}
        </div>
        <div class="product-info">
            <a href="shop.html?category=${encodeURIComponent(p.category)}" class="link">&larr; ${p.category}</a>
            <h1>${p.name}</h1>
            <p class="product-price">${priceHTML(p)}</p>
            <p class="product-desc">${p.description}</p>
            <button class="btn" data-add="${p.id}">Add to cart</button>
            ${specsHTML(p)}
        </div>`;
});