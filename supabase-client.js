// Shared Supabase browser client & HTML escaping utilities.
(function (global) {
    let clientInstance = null;

    function escapeHTML(value) {
        return String(value ?? "")
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#39;");
    }

    function getSupabaseClient() {
        if (clientInstance) return clientInstance;
        const cfg = global.TECHDISTRICT_SUPABASE;
        if (!cfg || !cfg.url || !cfg.publishableKey) {
            throw new Error("Supabase configuration is missing.");
        }
        if (!global.supabase || typeof global.supabase.createClient !== "function") {
            throw new Error("Supabase client library failed to load.");
        }
        clientInstance = global.supabase.createClient(cfg.url, cfg.publishableKey, {
            auth: {
                persistSession: true,
                autoRefreshToken: true,
                detectSessionInUrl: true
            }
        });
        return clientInstance;
    }

    global.TechDistrictSupa = {
        escapeHTML,
        getClient: getSupabaseClient,
        bucket: (global.TECHDISTRICT_SUPABASE && global.TECHDISTRICT_SUPABASE.storageBucket) || "product-images"
    };
})(window);
