document.addEventListener("DOMContentLoaded", async () => {
    await (window.TD_PRODUCTS_READY || Promise.resolve());
    const grid = document.getElementById("product-grid");
    const search = document.getElementById("search");
    const sort = document.getElementById("sort");
    const filters = document.getElementById("filters");
    const resultCount = document.getElementById("result-count");

    // Start with the category from the URL
    const params = new URLSearchParams(location.search);
    let activeCategory = CATEGORIES.includes(params.get("category")) ? params.get("category") : "All";

    // Category filter buttons
    filters.innerHTML = ["All", ...CATEGORIES].map(cat =>
        `<button type="button" class="chip" data-category="${cat}" aria-pressed="${cat === activeCategory}">${cat}</button>`
    ).join("");

    // Upgrade native <select id="sort"> into a styled, accessible TechDistrict dropdown
    function initSortDropdown(selectEl) {
        if (!selectEl || selectEl.dataset.enhanced === "true") return;
        selectEl.dataset.enhanced = "true";

        const wrapper = document.createElement("div");
        wrapper.className = "td-select";
        selectEl.parentNode.insertBefore(wrapper, selectEl);
        wrapper.appendChild(selectEl);

        selectEl.classList.add("sr-only-select");
        selectEl.tabIndex = -1;
        selectEl.setAttribute("aria-hidden", "true");

        const options = [...selectEl.options];
        const trigger = document.createElement("button");
        trigger.type = "button";
        trigger.className = "td-select-trigger";
        trigger.id = "sort-trigger";
        trigger.setAttribute("aria-haspopup", "listbox");
        trigger.setAttribute("aria-expanded", "false");
        trigger.setAttribute("aria-controls", "sort-menu");
        trigger.setAttribute("aria-label", "Sort products");

        const labelSpan = document.createElement("span");
        labelSpan.className = "td-select-label";

        const chevron = document.createElementNS("http://www.w3.org/2000/svg", "svg");
        chevron.setAttribute("class", "td-select-chevron");
        chevron.setAttribute("viewBox", "0 0 20 20");
        chevron.setAttribute("fill", "none");
        chevron.setAttribute("stroke", "currentColor");
        chevron.setAttribute("stroke-width", "2");
        chevron.setAttribute("aria-hidden", "true");
        const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
        path.setAttribute("d", "M5 7.5l5 5 5-5");
        path.setAttribute("stroke-linecap", "round");
        path.setAttribute("stroke-linejoin", "round");
        chevron.appendChild(path);

        trigger.append(labelSpan, chevron);

        const menu = document.createElement("ul");
        menu.className = "td-select-menu";
        menu.id = "sort-menu";
        menu.setAttribute("role", "listbox");
        menu.setAttribute("aria-label", "Sort products");
        menu.tabIndex = -1;

        menu.innerHTML = options.map(opt => `
            <li class="td-select-option" role="option" data-value="${opt.value}" aria-selected="${opt.value === selectEl.value}">
                <span>${opt.textContent}</span>
                <span class="td-select-check" aria-hidden="true">&#10003;</span>
            </li>
        `).join("");

        wrapper.append(trigger, menu);

        const items = [...menu.querySelectorAll(".td-select-option")];
        let focusedIndex = Math.max(0, options.findIndex(o => o.value === selectEl.value));

        function syncUI() {
            const selectedOpt = options.find(o => o.value === selectEl.value) || options[0];
            labelSpan.textContent = `Sort: ${selectedOpt.textContent}`;
            items.forEach((li, idx) => {
                const selected = li.dataset.value === selectEl.value;
                li.setAttribute("aria-selected", String(selected));
                if (selected) focusedIndex = idx;
            });
        }

        function setFocusIndex(idx) {
            focusedIndex = (idx + items.length) % items.length;
            items.forEach((li, i) => li.classList.toggle("is-focused", i === focusedIndex));
        }

        function setOpen(open) {
            wrapper.classList.toggle("open", open);
            trigger.setAttribute("aria-expanded", String(open));
            if (open) {
                const selectedIdx = items.findIndex(li => li.dataset.value === selectEl.value);
                setFocusIndex(selectedIdx >= 0 ? selectedIdx : 0);
            } else {
                items.forEach(li => li.classList.remove("is-focused"));
            }
        }

        function choose(value) {
            const changed = selectEl.value !== value;
            selectEl.value = value;
            syncUI();
            setOpen(false);
            trigger.focus();
            if (changed) selectEl.dispatchEvent(new Event("change", { bubbles: true }));
        }

        trigger.addEventListener("click", () => {
            setOpen(!wrapper.classList.contains("open"));
        });

        menu.addEventListener("click", e => {
            const opt = e.target.closest(".td-select-option");
            if (opt) choose(opt.dataset.value);
        });

        trigger.addEventListener("keydown", e => {
            const isOpen = wrapper.classList.contains("open");
            if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                e.preventDefault();
                if (!isOpen) setOpen(true);
                else setFocusIndex(focusedIndex + (e.key === "ArrowDown" ? 1 : -1));
            } else if (isOpen && e.key === "Home") {
                e.preventDefault();
                setFocusIndex(0);
            } else if (isOpen && e.key === "End") {
                e.preventDefault();
                setFocusIndex(items.length - 1);
            } else if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                if (!isOpen) setOpen(true);
                else choose(items[focusedIndex].dataset.value);
            } else if (e.key === "Escape" && isOpen) {
                e.preventDefault();
                setOpen(false);
            } else if (e.key === "Tab" && isOpen) {
                setOpen(false);
            }
        });

        document.addEventListener("click", e => {
            if (!wrapper.contains(e.target)) setOpen(false);
        });

        selectEl.addEventListener("change", syncUI);
        syncUI();
    }

    initSortDropdown(sort);

    function matchesSearch(p, term) {
        if (!term) return true;
        if (p.name.toLowerCase().includes(term)) return true;
        if (p.description.toLowerCase().includes(term)) return true;
        if (p.category.toLowerCase().includes(term)) return true;
        if (p.specs) {
            return Object.values(p.specs).some(val =>
                String(val).toLowerCase().includes(term)
            );
        }
        return false;
    }

    // Filters, sorts and shows the products.
    function render() {
        const term = search.value.trim().toLowerCase();

        // Keep only products in the chosen category that match the search term
        const list = PRODUCTS.filter(p =>
            (activeCategory === "All" || p.category === activeCategory) &&
            matchesSearch(p, term)
        );

        const sorters = {
            featured: (a, b) => b.featured - a.featured || a.id - b.id,
            "price-asc": (a, b) => currentPrice(a) - currentPrice(b),
            "price-desc": (a, b) => currentPrice(b) - currentPrice(a),
            name: (a, b) => a.name.localeCompare(b.name),
        };

        list.sort(sorters[sort.value] || sorters.featured);

        // Highlight the active category chip and keep aria-pressed in sync
        filters.querySelectorAll(".chip").forEach(chip => {
            const isActive = chip.dataset.category === activeCategory;
            chip.classList.toggle("active", isActive);
            chip.setAttribute("aria-pressed", String(isActive));
        });

        resultCount.textContent = `${list.length} ${list.length === 1 ? "item" : "items"}`;
        grid.innerHTML = list.length
            ? list.map(productCard).join("")
            : `<p class="no-results">No products match your search.</p>`;
    }

    // When a category button is clicked: update the URL and redraw.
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

    search.addEventListener("input", render);
    sort.addEventListener("change", render);

    render();
});
