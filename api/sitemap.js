module.exports = async function (req, res) {
    const baseUrl = "https://techdistrict-shop.vercel.app";
    const supabaseUrl = process.env.SUPABASE_URL;
    const supabaseKey = process.env.SUPABASE_PUBLISHABLE_KEY;

    if (!supabaseUrl || !supabaseKey) {
        return res.status(500).send("Sitemap configuration missing");
    }

    try {
        const response = await fetch(
            `${supabaseUrl}/rest/v1/products?select=id,updated_at&is_available=eq.true&stock_quantity=gt.0&order=id.asc`,
            {
                headers: {
                    apikey: supabaseKey,
                    Authorization: `Bearer ${supabaseKey}`
                }
            }
        );

        if (!response.ok) {
            throw new Error(`Supabase returned ${response.status}`);
        }

        const products = await response.json();

        const urls = [
            `${baseUrl}/`,
            `${baseUrl}/shop.html`,
            ...products.map(product =>
                `${baseUrl}/product.html?id=${encodeURIComponent(product.id)}`
            )
        ];

        const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map(url => `    <url><loc>${url}</loc></url>`).join("\n")}
</urlset>`;

        res.setHeader("Content-Type", "application/xml; charset=utf-8");
        res.setHeader("Cache-Control", "public, s-maxage=300, stale-while-revalidate=600");
        return res.status(200).send(xml);
    } catch (error) {
        console.error("[TechDistrict sitemap]", error);
        return res.status(500).send("Unable to generate sitemap");
    }
};
