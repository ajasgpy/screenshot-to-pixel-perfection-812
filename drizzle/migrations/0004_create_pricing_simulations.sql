ALTER TABLE public.products
  ADD COLUMN supplier_name text NOT NULL DEFAULT '',
  ADD COLUMN inbound_freight numeric NOT NULL DEFAULT 0,
  ADD COLUMN ipi_cost numeric NOT NULL DEFAULT 0,
  ADD COLUMN icms_st_cost numeric NOT NULL DEFAULT 0,
  ADD COLUMN stock_quantity numeric NOT NULL DEFAULT 0;

ALTER TABLE public.products
  ADD CONSTRAINT products_supplier_name_check CHECK (char_length(supplier_name) <= 160),
  ADD CONSTRAINT products_inbound_freight_check CHECK (inbound_freight >= 0),
  ADD CONSTRAINT products_ipi_cost_check CHECK (ipi_cost >= 0),
  ADD CONSTRAINT products_icms_st_cost_check CHECK (icms_st_cost >= 0),
  ADD CONSTRAINT products_stock_quantity_check CHECK (stock_quantity >= 0);

ALTER TABLE public.tenant_tax_profiles DROP CONSTRAINT tenant_tax_profiles_treatment_check;
ALTER TABLE public.tenant_tax_profiles ADD CONSTRAINT tenant_tax_profiles_treatment_check CHECK (treatment IN ('applicable', 'not_applicable', 'specific', 'zeroed'));
ALTER TABLE public.product_tax_rules DROP CONSTRAINT product_tax_rules_treatment_check;
ALTER TABLE public.product_tax_rules ADD CONSTRAINT product_tax_rules_treatment_check CHECK (treatment IN ('inherit', 'applicable', 'not_applicable', 'specific', 'zeroed'));

ALTER TABLE public.sales_channels ADD CONSTRAINT sales_channels_tenant_id_id_key UNIQUE (tenant_id, id);

CREATE TABLE public.pricing_simulations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  product_id uuid NOT NULL,
  channel_id uuid NOT NULL,
  desired_margin numeric NOT NULL DEFAULT 10,
  units_per_order integer NOT NULL DEFAULT 1,
  commission_rate numeric NOT NULL DEFAULT 0,
  channel_tax_rate numeric NOT NULL DEFAULT 0,
  fixed_fee numeric NOT NULL DEFAULT 0,
  packaging_cost numeric NOT NULL DEFAULT 0,
  logistics_cost numeric NOT NULL DEFAULT 0,
  other_expenses numeric NOT NULL DEFAULT 0,
  reference_price numeric NOT NULL DEFAULT 0,
  tax_rules jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT pricing_simulations_tenant_product_channel_key UNIQUE (tenant_id, product_id, channel_id),
  CONSTRAINT pricing_simulations_tenant_product_fkey FOREIGN KEY (tenant_id, product_id) REFERENCES public.products(tenant_id, id) ON DELETE CASCADE,
  CONSTRAINT pricing_simulations_tenant_channel_fkey FOREIGN KEY (tenant_id, channel_id) REFERENCES public.sales_channels(tenant_id, id) ON DELETE CASCADE,
  CONSTRAINT pricing_simulations_desired_margin_check CHECK (desired_margin >= 0 AND desired_margin < 100),
  CONSTRAINT pricing_simulations_units_per_order_check CHECK (units_per_order >= 1),
  CONSTRAINT pricing_simulations_commission_rate_check CHECK (commission_rate >= 0 AND commission_rate < 100),
  CONSTRAINT pricing_simulations_channel_tax_rate_check CHECK (channel_tax_rate >= 0 AND channel_tax_rate < 100),
  CONSTRAINT pricing_simulations_fixed_fee_check CHECK (fixed_fee >= 0),
  CONSTRAINT pricing_simulations_packaging_cost_check CHECK (packaging_cost >= 0),
  CONSTRAINT pricing_simulations_logistics_cost_check CHECK (logistics_cost >= 0),
  CONSTRAINT pricing_simulations_other_expenses_check CHECK (other_expenses >= 0),
  CONSTRAINT pricing_simulations_reference_price_check CHECK (reference_price >= 0),
  CONSTRAINT pricing_simulations_tax_rules_check CHECK (jsonb_typeof(tax_rules) = 'array')
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.pricing_simulations TO authenticated;
GRANT ALL ON public.pricing_simulations TO service_role;
ALTER TABLE public.pricing_simulations ENABLE ROW LEVEL SECURITY;

CREATE POLICY pricing_simulations_read ON public.pricing_simulations FOR SELECT TO authenticated
USING (tenant_id IN (SELECT tenant_id FROM public.tenant_members WHERE user_id = (SELECT auth.uid())));
CREATE POLICY pricing_simulations_insert ON public.pricing_simulations FOR INSERT TO authenticated
WITH CHECK (tenant_id IN (SELECT tenant_id FROM public.tenant_members WHERE user_id = (SELECT auth.uid()) AND role = 'owner'));
CREATE POLICY pricing_simulations_update ON public.pricing_simulations FOR UPDATE TO authenticated
USING (tenant_id IN (SELECT tenant_id FROM public.tenant_members WHERE user_id = (SELECT auth.uid()) AND role = 'owner'))
WITH CHECK (tenant_id IN (SELECT tenant_id FROM public.tenant_members WHERE user_id = (SELECT auth.uid()) AND role = 'owner'));
CREATE POLICY pricing_simulations_delete ON public.pricing_simulations FOR DELETE TO authenticated
USING (tenant_id IN (SELECT tenant_id FROM public.tenant_members WHERE user_id = (SELECT auth.uid()) AND role = 'owner'));

CREATE INDEX pricing_simulations_tenant_channel_idx ON public.pricing_simulations (tenant_id, channel_id);

CREATE OR REPLACE FUNCTION public.save_product(p_tenant uuid, p_product uuid, p_data jsonb, p_taxes jsonb)
RETURNS uuid
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE result_id uuid; r jsonb;
BEGIN
  IF NOT EXISTS(SELECT 1 FROM public.tenant_members WHERE tenant_id=p_tenant AND user_id=(SELECT auth.uid()) AND role='owner') THEN
    RAISE EXCEPTION 'Sem permissão para esta organização';
  END IF;
  IF jsonb_array_length(p_taxes)<>6 OR (SELECT count(DISTINCT x->>'tax') FROM jsonb_array_elements(p_taxes) x)<>6 THEN
    RAISE EXCEPTION 'Informe os seis tributos';
  END IF;
  IF p_product IS NULL OR p_product='00000000-0000-0000-0000-000000000000'::uuid THEN
    INSERT INTO public.products(tenant_id,name,sku,ean,unit,supplier_name,base_cost,inbound_freight,ipi_cost,icms_st_cost,additional_cost,stock_quantity,active)
    VALUES(p_tenant,p_data->>'name',p_data->>'sku',coalesce(p_data->>'ean',''),p_data->>'unit',coalesce(p_data->>'supplier_name',''),(p_data->>'base_cost')::numeric,(p_data->>'inbound_freight')::numeric,(p_data->>'ipi_cost')::numeric,(p_data->>'icms_st_cost')::numeric,(p_data->>'additional_cost')::numeric,(p_data->>'stock_quantity')::numeric,(p_data->>'active')::boolean)
    RETURNING id INTO result_id;
  ELSE
    UPDATE public.products SET name=p_data->>'name',sku=p_data->>'sku',ean=coalesce(p_data->>'ean',''),unit=p_data->>'unit',supplier_name=coalesce(p_data->>'supplier_name',''),base_cost=(p_data->>'base_cost')::numeric,inbound_freight=(p_data->>'inbound_freight')::numeric,ipi_cost=(p_data->>'ipi_cost')::numeric,icms_st_cost=(p_data->>'icms_st_cost')::numeric,additional_cost=(p_data->>'additional_cost')::numeric,stock_quantity=(p_data->>'stock_quantity')::numeric,active=(p_data->>'active')::boolean
    WHERE id=p_product AND tenant_id=p_tenant RETURNING id INTO result_id;
    IF result_id IS NULL THEN RAISE EXCEPTION 'Produto não encontrado'; END IF;
  END IF;
  FOR r IN SELECT * FROM jsonb_array_elements(p_taxes) LOOP
    INSERT INTO public.product_tax_rules(tenant_id,product_id,tax,treatment,rate,credit_rate)
    VALUES(p_tenant,result_id,r->>'tax',r->>'treatment',(r->>'rate')::numeric,(r->>'credit_rate')::numeric)
    ON CONFLICT(tenant_id,product_id,tax) DO UPDATE SET treatment=excluded.treatment,rate=excluded.rate,credit_rate=excluded.credit_rate;
  END LOOP;
  RETURN result_id;
END;
$$;