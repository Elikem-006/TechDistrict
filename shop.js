
document.addEventListener("DOMContentLoaded", async () => {
    const earlyGrid = document.getElementById("product-grid");
    const cardSkeleton = '<article class="card skeleton-card" aria-hidden="true"><div class="card-media skeleton"></div><div class="card-body"><div class="skeleton skeleton-line"></div><div class="skeleton skeleton-line is-short"></div><div class="skeleton skeleton-line"></div></div></article>';
    earlyGrid.innerHTML = Array.from({ length: 6 }, () => cardSkeleton).join("");
    try {
        await (window.TD_PRODUCTS_READY || Promise.resolve());
    } catch (error) {
        console.warn("[TechDistrict] Catalogue load failed.", error);
    }

    const grid = document.getElementById("product-grid");
    const search = document.getElementById("search");
    const sort = document.getElementById("sort");
    const filters = document.getElementById("filters");
    const resultCount = document.getElementById("result-count");

    earlyGrid.setAttribute("aria-busy", "false");
    earlyGrid.classList.add("fade-in");

    const params = new URLSearchParams(location.search);
    let activeCategory = CATEGORIES.includes(params.get("category"))
        ? params.get("category")
        : "All";

    // Category filter buttons
    filters.innerHTML = ["All", ...CATEGORIES].map(cat =>
        `<button type="button" class="chip" data-category="${escapeHTML(cat)}" aria-pressed="${cat === activeCategory}">${escapeHTML(cat)}</button>`
    ).join("");

    // Upgrade the native select into a TechDistrict dropdown.
    function initSortDropdown(selectEl) {
        if (!selectEl || selectEl.dataset.enhanced === "true") return;
        selectEl.dataset.enhanced = "true";

        const wrapper = document.createElement("div");
        wrapper.className = "td-select";
        selectEl.parentNode.insertBefore(wrapper, selectEl);
        wrapper.appendChild(selectEl);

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

        selectEl.classList.add("sr-only-select");
        selectEl.tabIndex = -1;
        selectEl.setAttribute("aria-hidden", "true");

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
            items[focusedIndex]?.scrollIntoView({ block: "nearest" });
        }

        function setOpen(open) {
            wrapper.classList.toggle("open", open);
            trigger.setAttribute("aria-expanded", String(open));

            if (open) {
                const triggerRect = trigger.getBoundingClientRect();
                const headerBottom = document.querySelector(".site-header")?.getBoundingClientRect().bottom || 0;
                const menuHeight = menu.scrollHeight;
                const roomAbove = Math.max(0, triggerRect.top - headerBottom - 12);
                const roomBelow = Math.max(0, window.innerHeight - triggerRect.bottom - 12);
                const openUp = roomBelow < menuHeight && roomAbove > roomBelow;
                const availableSpace = openUp ? roomAbove : roomBelow;
                wrapper.classList.toggle("open-up", openUp);
                menu.style.maxHeight = `${Math.max(1, Math.min(menuHeight, availableSpace))}px`;
                const selectedIdx = items.findIndex(li => li.dataset.value === selectEl.value);
                setFocusIndex(selectedIdx >= 0 ? selectedIdx : 0);
            } else {
                wrapper.classList.remove("open-up");
                menu.style.maxHeight = "";
                items.forEach(li => li.classList.remove("is-focused"));
            }
        }

        function choose(value) {
            const changed = selectEl.value !== value;
            selectEl.value = value;
            syncUI();
            setOpen(false);
            trigger.focus();

            if (changed) {
                selectEl.dispatchEvent(new Event("change", { bubbles: true }));
            }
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

        window.addEventListener("resize", () => {
            if (wrapper.classList.contains("open")) setOpen(true);
        });

        selectEl.addEventListener("change", syncUI);
        syncUI();
    }

    // Mobile toolbar controls
    const toolbar = document.querySelector(".toolbar");
    const searchToggle = document.getElementById("mobile-search-toggle");
    const filterToggle = document.getElementById("mobile-filter-toggle");

    if (toolbar && searchToggle && filterToggle && search) {
        searchToggle.addEventListener("click", () => {
            const open = toolbar.classList.toggle("mobile-search-open");
            toolbar.classList.remove("mobile-filter-open");

            searchToggle.setAttribute("aria-expanded", String(open));
            filterToggle.setAttribute("aria-expanded", "false");
            searchToggle.setAttribute("aria-label", open ? "Close search" : "Open search");
            filterToggle.setAttribute("aria-label", "Open sorting options");

            const sortTrigger = document.getElementById("sort-trigger");
            const sortWrapper = sortTrigger?.closest(".td-select");

            if (sortTrigger && sortWrapper?.classList.contains("open")) {
                sortTrigger.click();
            }

            if (open) search.focus();
        });

        filterToggle.addEventListener("click", () => {
            const open = toolbar.classList.toggle("mobile-filter-open");
            toolbar.classList.remove("mobile-search-open");

            filterToggle.setAttribute("aria-expanded", String(open));
            searchToggle.setAttribute("aria-expanded", "false");
            filterToggle.setAttribute("aria-label", open ? "Close sorting options" : "Open sorting options");
            searchToggle.setAttribute("aria-label", "Open search");
        });
    }

    // Update the toolbar corners while it is stuck below the header.
    if (toolbar) {
        const stickyTop = 64;
        const mobileToolbar = window.matchMedia("(max-width: 767px)");

        function updateToolbarStickyState() {
            const rect = toolbar.getBoundingClientRect();
            const isStuck =
                mobileToolbar.matches &&
                rect.top <= stickyTop &&
                rect.bottom > stickyTop;

            toolbar.classList.toggle("is-stuck", isStuck);
        }

        window.addEventListener("scroll", updateToolbarStickyState, {
            passive: true
        });

        window.addEventListener("resize", updateToolbarStickyState);
        mobileToolbar.addEventListener("change", updateToolbarStickyState);

        updateToolbarStickyState();
    }

    initSortDropdown(sort);

    const normalizeSearchText = value => String(value || "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
    const foldRepeatedLetters = word => word.replace(/(.)\1+/g, "$1");
    const oneAdjacentSwap = (a, b) => {
        if (a.length !== b.length) return false;
        const mismatches = [];
        for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) mismatches.push(i);
        return mismatches.length === 2 && mismatches[1] === mismatches[0] + 1 &&
            a[mismatches[0]] === b[mismatches[1]] && a[mismatches[1]] === b[mismatches[0]];
    };
    const editDistanceWithin = (a, b, limit) => {
        if (Math.abs(a.length - b.length) > limit) return false;
        let previous = Array.from({ length: b.length + 1 }, (_, index) => index);
        for (let i = 1; i <= a.length; i++) {
            const current = [i];
            let rowMin = i;
            for (let j = 1; j <= b.length; j++) {
                current[j] = Math.min(current[j - 1] + 1, previous[j] + 1, previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
                rowMin = Math.min(rowMin, current[j]);
            }
            if (rowMin > limit) return false;
            previous = current;
        }
        return previous[b.length] <= limit;
    };

    function matchesSearchText(value, term) {
        if (!term) return true;
        const words = normalizeSearchText(value)
            .split(/[^a-z0-9]+/).filter(Boolean).map(foldRepeatedLetters);
        const query = normalizeSearchText(term).trim().split(/\s+/).map(foldRepeatedLetters).join(" ");
        if (!query) return true;
        if (words.join(" ").includes(query)) return true;

        return query.split(/\s+/).every(queryWord => words.some(word => {
            if (word.includes(queryWord)) return true;
            if (Math.min(word.length, queryWord.length) < 3) return false;
            if (oneAdjacentSwap(word, queryWord)) return true;
            const limit = Math.min(2, Math.max(1, Math.floor(Math.min(word.length, queryWord.length) / 5)));
            return editDistanceWithin(word, queryWord, limit);
        }));
    }

    function matchesSearch(p, term) {
        const specs = Object.entries(p.specs || {}).flatMap(([label, value]) => [label, value]);
        return matchesSearchText([p.name, p.description, p.category, p.brand, ...specs].join(" "), term);
    }

    // Filter, sort and display products.
    function render() {
        const term = search.value.trim().toLowerCase();

        const categoryProducts = PRODUCTS.filter(p => activeCategory === "All" || p.category === activeCategory);
        const normalizedTerm = normalizeSearchText(term).trim().replace(/\s+/g, " ");
        const exactTitleMatches = normalizedTerm
            ? categoryProducts.filter(p => normalizeSearchText(p.name).includes(normalizedTerm))
            : categoryProducts;
        const titleMatches = exactTitleMatches.length
            ? exactTitleMatches
            : categoryProducts.filter(p => matchesSearchText(p.name, term));
        const candidates = titleMatches.length ? titleMatches : categoryProducts;
        const list = candidates.filter(p => matchesSearch(p, term));

        const sorters = {
            featured: (a, b) => b.featured - a.featured || a.id - b.id,
            "price-asc": (a, b) => currentPrice(a) - currentPrice(b),
            "price-desc": (a, b) => currentPrice(b) - currentPrice(a),
            name: (a, b) => a.name.localeCompare(b.name),
        };

        list.sort(sorters[sort.value] || sorters.featured);

        filters.querySelectorAll(".chip").forEach(chip => {
            const isActive = chip.dataset.category === activeCategory;
            chip.classList.toggle("active", isActive);
            chip.setAttribute("aria-pressed", String(isActive));
        });

        resultCount.textContent = `${list.length} ${list.length === 1 ? "item" : "items"}`;
        grid.innerHTML = list.length
            ? list.map(productCard).join("")
            : PRODUCTS.length === 0 ? catalogueStatusMarkup()
                : `<p class="no-results">No products match those filters. Try a shorter search or clear a filter.</p>`;
        bindCatalogueRetry(grid);
    }

    // Update the URL when a category is selected.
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

    let viewedIds = [];
    try {
        const saved = JSON.parse(localStorage.getItem("techdistrict-recently-viewed") || "[]");
        viewedIds = Array.isArray(saved) ? saved.map(Number).filter(Number.isFinite) : [];
    } catch { }
    const viewedProducts = viewedIds.map(id => PRODUCTS.find(product => product.id === id))
        .filter(product => product && product.isAvailable !== false);
    const recentlyViewed = document.getElementById("recently-viewed");
    if (viewedProducts.length && recentlyViewed) {
        recentlyViewed.hidden = false;
        document.getElementById("recently-viewed-grid").innerHTML = viewedProducts.map(productCard).join("");
    }

    window.addEventListener("td:products-updated", () => {
        if (activeCategory !== "All" && !CATEGORIES.includes(activeCategory)) activeCategory = "All";
        filters.innerHTML = ["All", ...CATEGORIES].map(cat =>
            `<button type="button" class="chip" data-category="${escapeHTML(cat)}" aria-pressed="${cat === activeCategory}">${escapeHTML(cat)}</button>`
        ).join("");
        render();
        const currentViewed = viewedIds.map(id => PRODUCTS.find(product => product.id === id))
            .filter(product => product && product.isAvailable !== false);
        if (currentViewed.length && recentlyViewed) {
            recentlyViewed.hidden = false;
            document.getElementById("recently-viewed-grid").innerHTML = currentViewed.map(productCard).join("");
        }
    });
    window.addEventListener("td:products-load-error", () => {
        grid.innerHTML = catalogueStatusMarkup();
        bindCatalogueRetry(grid);
    });
});
