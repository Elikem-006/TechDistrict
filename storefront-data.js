// TechDistrict storefront data bridge.
// Loads products from Supabase and swaps them into PRODUCTS / CATEGORIES.
// If anything fails, the local catalogue in products.js stays in use.
(function (global) {
    "use strict";

    var TIMEOUT_MS = 4000;

    // Supabase row (snake_case) -> existing frontend product (camelCase)
    function mapRow(row) {
        var p = {
            id: Number(row.id),
            name: row.name,
            description: row.description,
            category: row.category,
            brand: row.brand,
            price: Number(row.price),
            specs: row.specs,
            image: row.image,
            images: row.images,
            hue: row.hue,
            featured: !!row.featured,
            stockQuantity: row.stock_quantity,
            isAvailable: row.is_available,
            outOfStockSince: row.out_of_stock_since
        };
        var sale = Number(row.sale_price);
        if (row.sale_price !== null && row.sale_price !== undefined && sale > 0) {
            p.salePrice = sale;
        }
        // Drop empty fields so they behave like fields missing from the local catalogue.
        Object.keys(p).forEach(function (k) {
            if (p[k] === null || p[k] === undefined) delete p[k];
        });
        return p;
    }

    function isValid(p) {
        return Number.isFinite(p.id) && p.name && p.category && Number.isFinite(p.price);
    }

    function fetchFromSupabase() {
        var cfg = global.TECHDISTRICT_SUPABASE;
        if (!cfg || !cfg.url || !cfg.publishableKey) {
            throw new Error("Supabase config missing");
        }
        if (!global.supabase || typeof global.supabase.createClient !== "function") {
            throw new Error("Supabase library did not load");
        }
        var client = global.supabase.createClient(cfg.url, cfg.publishableKey, {
            auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
        });
        return client.from("products").select("*").order("id", { ascending: true })
            .then(function (res) {
                if (res.error) throw res.error;
                return res.data || [];
            });
    }

    function withTimeout(promise, ms) {
        return new Promise(function (resolve, reject) {
            var timer = setTimeout(function () {
                reject(new Error("Timed out after " + ms + " ms"));
            }, ms);
            promise.then(
                function (v) { clearTimeout(timer); resolve(v); },
                function (e) { clearTimeout(timer); reject(e); }
            );
        });
    }

    var started = Date.now();
    global.TD_PRODUCTS_SOURCE = "local";

    global.TD_PRODUCTS_READY = withTimeout(Promise.resolve().then(fetchFromSupabase), TIMEOUT_MS)
        .then(function (rows) {
            var mapped = rows.map(mapRow).filter(isValid);
            if (rows.length !== mapped.length) {
                console.warn("[TechDistrict] Skipped " + (rows.length - mapped.length) + " invalid product row(s).");
            }
            if (!mapped.length) throw new Error("Supabase returned no usable products");

            PRODUCTS = mapped;
            CATEGORIES = Array.from(new Set(PRODUCTS.map(function (p) { return p.category; })));
            global.TD_PRODUCTS_SOURCE = "supabase";
            console.log("[TechDistrict] Loaded " + PRODUCTS.length + " products from Supabase (" +
                (Date.now() - started) + " ms). Categories: " + CATEGORIES.join(", "));
        })
        .catch(function (err) {
            console.warn("[TechDistrict] Supabase unavailable, using local catalogue (" +
                PRODUCTS.length + " products). Reason: " + (err && err.message ? err.message : err));
        });
})(window);