-- Add per-product pickup assignment and admin-managed order archiving.
-- Existing products are assigned to Farmers' Haus through the new column default.
ALTER TABLE public.products
    ADD COLUMN IF NOT EXISTS pickup_location TEXT NOT NULL DEFAULT 'Farmers'' Haus, North Legon';

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conrelid = 'public.products'::regclass
          AND conname = 'products_pickup_location_check'
    ) THEN
        ALTER TABLE public.products
            ADD CONSTRAINT products_pickup_location_check
            CHECK (pickup_location IN ('Farmers'' Haus, North Legon', 'Accra, Circle'));
    END IF;
END;
$$;

ALTER TABLE public.orders
    ADD COLUMN IF NOT EXISTS archived_at TIMESTAMPTZ;
CREATE INDEX IF NOT EXISTS idx_orders_archived_created_at
    ON public.orders (archived_at, created_at DESC);
GRANT UPDATE (archived_at) ON public.orders TO authenticated;

CREATE OR REPLACE FUNCTION public.place_storefront_order(
    p_idempotency_key UUID,
    p_customer_name TEXT,
    p_customer_phone TEXT,
    p_fulfilment_method TEXT,
    p_delivery_address JSONB,
    p_items JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_existing public.orders%ROWTYPE;
    v_product public.products%ROWTYPE;
    v_line RECORD;
    v_order_id BIGINT;
    v_order_number TEXT;
    v_unit_price NUMERIC(10, 2);
    v_total NUMERIC(12, 2) := 0;
    v_item_count INTEGER := 0;
    v_pickup_location TEXT;
    v_location_count INTEGER := 0;
BEGIN
    IF p_idempotency_key IS NULL THEN
        RAISE EXCEPTION 'A request key is required.';
    END IF;
    PERFORM pg_advisory_xact_lock(hashtext(p_idempotency_key::TEXT));

    SELECT * INTO v_existing
    FROM public.orders
    WHERE idempotency_key = p_idempotency_key;
    IF FOUND THEN
        IF v_existing.customer_name IS DISTINCT FROM btrim(p_customer_name)
            OR v_existing.customer_phone IS DISTINCT FROM p_customer_phone
            OR v_existing.fulfilment_method IS DISTINCT FROM p_fulfilment_method
            OR v_existing.delivery_address IS DISTINCT FROM p_delivery_address THEN
            RAISE EXCEPTION 'This request key was already used for different order details.';
        END IF;
        IF EXISTS (
            SELECT 1
            FROM (
                SELECT product_id, sum(quantity)::INTEGER AS quantity
                FROM jsonb_to_recordset(p_items) AS requested(product_id BIGINT, quantity INTEGER)
                GROUP BY product_id
            ) AS requested
            FULL JOIN (
                SELECT product_id, sum(quantity)::INTEGER AS quantity
                FROM public.order_items
                WHERE order_id = v_existing.id
                GROUP BY product_id
            ) AS saved USING (product_id)
            WHERE requested.quantity IS DISTINCT FROM saved.quantity
        ) THEN
            RAISE EXCEPTION 'This request key was already used for a different cart.';
        END IF;
        RETURN jsonb_build_object(
            'order_id', v_existing.id,
            'order_number', v_existing.order_number,
            'total_amount', v_existing.total_amount,
            'collection_location', v_existing.collection_location,
            'items', COALESCE((
                SELECT jsonb_agg(jsonb_build_object(
                    'product_name', item.product_name,
                    'quantity', item.quantity,
                    'unit_price', item.unit_price,
                    'line_total', item.line_total
                ) ORDER BY item.id)
                FROM public.order_items AS item WHERE item.order_id = v_existing.id
            ), '[]'::JSONB)
        );
    END IF;

    IF p_customer_name IS NULL OR char_length(btrim(p_customer_name)) NOT BETWEEN 1 AND 120 THEN
        RAISE EXCEPTION 'Enter a valid customer name.';
    END IF;
    IF p_customer_phone IS NULL OR p_customer_phone !~ '^[+][1-9][0-9]{7,14}$' THEN
        RAISE EXCEPTION 'Enter a valid international phone number.';
    END IF;
    IF p_fulfilment_method IS NULL OR p_fulfilment_method NOT IN ('delivery', 'collection') THEN
        RAISE EXCEPTION 'Choose a valid fulfilment method.';
    END IF;
    IF jsonb_typeof(p_items) IS DISTINCT FROM 'array' THEN
        RAISE EXCEPTION 'Order items must be sent as a list.';
    END IF;
    IF jsonb_array_length(p_items) = 0 THEN
        RAISE EXCEPTION 'The order must contain at least one item.';
    END IF;
    IF p_fulfilment_method = 'delivery' AND (
        p_delivery_address IS NULL
        OR NULLIF(btrim(p_delivery_address->>'region'), '') IS NULL
        OR NULLIF(btrim(p_delivery_address->>'town'), '') IS NULL
        OR NULLIF(btrim(p_delivery_address->>'area'), '') IS NULL
        OR NULLIF(btrim(p_delivery_address->>'address'), '') IS NULL
    ) THEN
        RAISE EXCEPTION 'Complete all required delivery address details.';
    END IF;
    IF p_fulfilment_method = 'collection' AND p_delivery_address IS NOT NULL THEN
        RAISE EXCEPTION 'Collection orders must not include a delivery address.';
    END IF;

    IF EXISTS (
        SELECT 1 FROM jsonb_to_recordset(p_items) AS requested(product_id BIGINT, quantity INTEGER)
        WHERE product_id IS NULL OR quantity IS NULL OR quantity <= 0
    ) THEN
        RAISE EXCEPTION 'Order item quantities must be positive whole numbers.';
    END IF;

    IF p_fulfilment_method = 'collection' THEN
        SELECT count(DISTINCT product.pickup_location), min(product.pickup_location)
        INTO v_location_count, v_pickup_location
        FROM (
            SELECT DISTINCT requested.product_id
            FROM jsonb_to_recordset(p_items) AS requested(product_id BIGINT, quantity INTEGER)
        ) AS requested_products
        JOIN public.products AS product ON product.id = requested_products.product_id;

        IF v_location_count <> 1 THEN
            RAISE EXCEPTION 'Pickup orders must contain products assigned to one pickup location.';
        END IF;
    END IF;

    INSERT INTO public.orders (
        idempotency_key, customer_name, customer_phone, fulfilment_method,
        delivery_address, collection_location, order_status, payment_status
    ) VALUES (
        p_idempotency_key,
        btrim(p_customer_name),
        p_customer_phone,
        p_fulfilment_method,
        CASE WHEN p_fulfilment_method = 'delivery' THEN p_delivery_address ELSE NULL END,
        CASE WHEN p_fulfilment_method = 'collection' THEN v_pickup_location ELSE NULL END,
        'pending',
        'unpaid'
    ) RETURNING id, order_number INTO v_order_id, v_order_number;

    FOR v_line IN
        SELECT product_id, sum(quantity)::INTEGER AS quantity
        FROM jsonb_to_recordset(p_items) AS requested(product_id BIGINT, quantity INTEGER)
        GROUP BY product_id
        ORDER BY product_id
    LOOP
        SELECT * INTO v_product
        FROM public.products
        WHERE id = v_line.product_id
        FOR UPDATE;

        IF NOT FOUND OR NOT v_product.is_available THEN
            RAISE EXCEPTION 'A selected product is no longer available.';
        END IF;
        IF v_product.stock_quantity < v_line.quantity THEN
            RAISE EXCEPTION 'Only % unit(s) of % remain in stock.', v_product.stock_quantity, v_product.name;
        END IF;

        v_unit_price := COALESCE(v_product.sale_price, v_product.price);
        UPDATE public.products
        SET stock_quantity = stock_quantity - v_line.quantity
        WHERE id = v_product.id;

        INSERT INTO public.order_items (
            order_id, product_id, product_name, quantity, unit_price, line_total
        ) VALUES (
            v_order_id, v_product.id, v_product.name, v_line.quantity,
            v_unit_price, v_unit_price * v_line.quantity
        );
        v_total := v_total + v_unit_price * v_line.quantity;
        v_item_count := v_item_count + 1;
    END LOOP;

    IF v_item_count = 0 THEN
        RAISE EXCEPTION 'The order must contain at least one valid product.';
    END IF;

    UPDATE public.orders SET total_amount = v_total WHERE id = v_order_id;

    RETURN jsonb_build_object(
        'order_id', v_order_id,
        'order_number', v_order_number,
        'total_amount', v_total,
        'collection_location', v_pickup_location,
        'items', COALESCE((
            SELECT jsonb_agg(jsonb_build_object(
                'product_name', item.product_name,
                'quantity', item.quantity,
                'unit_price', item.unit_price,
                'line_total', item.line_total
            ) ORDER BY item.id)
            FROM public.order_items AS item WHERE item.order_id = v_order_id
        ), '[]'::JSONB)
    );
END;
$$;


REVOKE ALL ON FUNCTION public.place_storefront_order(UUID, TEXT, TEXT, TEXT, JSONB, JSONB) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.place_storefront_order(UUID, TEXT, TEXT, TEXT, JSONB, JSONB) TO anon, authenticated;
