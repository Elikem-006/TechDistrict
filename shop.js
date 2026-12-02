document.addEventListener("DOMContentLoaded", () => {
    const grid = document.getElementById("product-grid");
    const search = document.getElementById("search");
    const sort = document.getElementById("sort");
    const filters = document.getElementById("filters");
    const resultCount = document.getElementById("result-count");

    // Start with the category from the URL
    const params = new URLSearchParams(location.search);
    let activeCategory = CATEGORIES.includes(params.get("category")) ? params.get("category") : "All";

    // category butons.
    filters.innerHTML = ["All", ...CATEGORIES].map(cat =>
        `<button class="chip" data-category="${cat}">${cat}</button>`
    ).join("");

    // Filters, sorts and shows the products.
    function render() {
        // The wordtyped in the search box
        const term = search.value.trim().toLowerCase();

        // Keep only products in the chosen category that match the search word
        let list = PRODUCTS.filter(p =>
            (activeCategory === "All" || p.category === activeCategory) &&
            (p.name.toLowerCase().includes(term) || p.description.toLowerCase().includes(term))
        );

        const sorters = {
            featured: (a, b) => b.featured - a.featured || a.id - b.id,
            "price-asc": (a, b) => currentPrice(a) - currentPrice(b),
            "price-desc": (a, b) => currentPrice(b) - currentPrice(a),
            name: (a, b) => a.name.localeCompare(b.name),
        };

        // Use the sort option the user picked
        list.sort(sorters[sort.value]);

        // Colour the button of the category that is active
        filters.querySelectorAll(".chip").forEach(chip => {
            chip.classList.toggle("active", chip.dataset.category === activeCategory);
        });

        // Show how many products were found
        resultCount.textContent = `${list.length} ${list.length === 1 ? "item" : "items"}`;
        // Show the product cards, or a message if nothing matches
        grid.innerHTML = list.length
            ? list.map(productCard).join("")
            : `<p class="no-results">No products match your search.</p>`;
    }

    // When a category button is clicked: update the web address, and redraw.
    filters.addEventListener("click", e => {
        const chip = e.target.closest("[data-category]");
        if (!chip) return;
        activeCategory = chip.dataset.category;
        const url = new URL(location);
        if (activeCategory === "All") url.searchParams.delete("category");
        else url.searchParams.set("category", activeCategory);
        history.replaceState(null, "", url);
        render();
    });

    // Redraw when the sort option changes.
    search.addEventListener("input", render);
    sort.addEventListener("change", render);


    render();
});