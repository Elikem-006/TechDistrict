// TechDistrict storefront data bridge.
// Loads the authoritative product catalogue from Supabase.
(function (global) {
    "use strict";

    var TIMEOUT_MS = 4000;
    var SETTINGS_DEFAULT_THRESHOLD = 3;
    var supabaseClient = null;
    var refreshTimer = null;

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
            pickupLocation: row.pickup_location,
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
        // Drop empty values before the product reaches storefront rendering.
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
        if (!supabaseClient) {
            supabaseClient = global.supabase.createClient(cfg.url, cfg.publishableKey, {
                auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
            });
        }
        return supabaseClient.from("products").select("*").order("id", { ascending: true })
            .then(function (res) {
                if (res.error) throw res.error;
                return res.data || [];
            });
    }

    function applyProductRows(rows) {
        var mapped = rows.map(mapRow).filter(isValid);
        if (rows.length !== mapped.length) {
            console.warn("[TechDistrict] Skipped " + (rows.length - mapped.length) + " invalid product row(s).");
        }
        PRODUCTS = mapped;
        CATEGORIES = Array.from(new Set(PRODUCTS.map(function (p) { return p.category; })));
        global.TD_PRODUCTS_SOURCE = "supabase";
        global.TD_PRODUCTS_STATUS = mapped.length ? "ready" : "empty";
        global.dispatchEvent(new CustomEvent("td:products-updated"));
        return mapped.length;
    }

    function refreshStorefrontSettings() {
        if (!supabaseClient) return Promise.resolve();
        return supabaseClient.from("storefront_settings").select("low_stock_threshold").eq("id", 1).maybeSingle()
            .then(function (res) {
                if (res.error) throw res.error;
                var threshold = Number(res.data && res.data.low_stock_threshold);
                if (Number.isInteger(threshold) && threshold >= 0 && threshold <= 9999) {
                    global.TD_LOW_STOCK_THRESHOLD = threshold;
                    global.dispatchEvent(new CustomEvent("td:products-updated"));
                }
            })
            .catch(function (error) {
                global.TD_LOW_STOCK_THRESHOLD = SETTINGS_DEFAULT_THRESHOLD;
                console.warn("[TechDistrict] Could not load the shared stock threshold; using the default.", error);
            });
    }

    function refreshProducts() {
        return fetchFromSupabase().then(function (rows) {
            applyProductRows(rows);
            return rows;
        });
    }

    function subscribeToStorefrontChanges() {
        if (!supabaseClient || !supabaseClient.channel) return;
        var scheduleRefresh = function () {
            global.clearTimeout(refreshTimer);
            refreshTimer = global.setTimeout(function () {
                refreshProducts().catch(function (error) {
                    console.warn("[TechDistrict] Stock refresh failed; keeping the last confirmed catalogue.", error);
                });
            }, 200);
        };

        supabaseClient.channel("techdistrict-storefront-catalogue")
            .on("postgres_changes", { event: "*", schema: "public", table: "products" }, scheduleRefresh)
            .on("postgres_changes", { event: "*", schema: "public", table: "storefront_settings" }, function () {
                refreshStorefrontSettings();
            })
            .subscribe(function (status) {
                global.TD_STOCK_REALTIME = status === "SUBSCRIBED";
            });
    }

    global.TD_REFRESH_PRODUCTS = refreshProducts;
    global.TD_LOW_STOCK_THRESHOLD = SETTINGS_DEFAULT_THRESHOLD;
    global.addEventListener("focus", function () {
        if (global.TD_PRODUCTS_SOURCE === "supabase") scheduleFocusRefresh();
    });

    function scheduleFocusRefresh() {
        global.clearTimeout(refreshTimer);
        refreshTimer = global.setTimeout(function () {
            refreshProducts().catch(function (error) {
                console.warn("[TechDistrict] Stock refresh failed after returning to the page.", error);
            });
        }, 100);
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
    global.TD_PRODUCTS_SOURCE = "loading";
    global.TD_PRODUCTS_STATUS = "loading";
    global.TD_PRODUCTS_ERROR = null;

    function setLoadFailure(error) {
        global.TD_PRODUCTS_SOURCE = "error";
        global.TD_PRODUCTS_STATUS = "error";
        global.TD_PRODUCTS_ERROR = error;
        global.dispatchEvent(new CustomEvent("td:products-load-error", { detail: error }));
        throw error;
    }

    global.TD_RETRY_PRODUCTS = function () {
        global.TD_PRODUCTS_STATUS = "loading";
        global.TD_PRODUCTS_ERROR = null;
        global.dispatchEvent(new CustomEvent("td:products-loading"));
        return withTimeout(refreshProducts(), TIMEOUT_MS)
            .then(function (rows) {
                subscribeToStorefrontChanges();
                refreshStorefrontSettings();
                return rows;
            })
            .catch(setLoadFailure);
    };

    global.TD_PRODUCTS_READY = withTimeout(Promise.resolve().then(fetchFromSupabase), TIMEOUT_MS)
        .then(function (rows) {
            applyProductRows(rows);
            subscribeToStorefrontChanges();
            refreshStorefrontSettings();
        })
        .then(function () {
            console.log("[TechDistrict] Loaded " + PRODUCTS.length + " products from Supabase (" +
                (Date.now() - started) + " ms). Categories: " + CATEGORIES.join(", "));
        })
        .catch(function (error) {
            console.warn("[TechDistrict] Supabase catalogue unavailable:", error);
            return setLoadFailure(error);
        });
})(window);
