ALTER TABLE public.pricing_simulations ALTER COLUMN tax_rules SET DEFAULT '[{"tax":"CBS","treatment":"inherit","rate":0,"credit_rate":0},{"tax":"IBS","treatment":"inherit","rate":0,"credit_rate":0},{"tax":"ICMS","treatment":"inherit","rate":0,"credit_rate":0},{"tax":"ISS","treatment":"inherit","rate":0,"credit_rate":0},{"tax":"IPI","treatment":"inherit","rate":0,"credit_rate":0},{"tax":"IS","treatment":"inherit","rate":0,"credit_rate":0}]'::jsonb;
CREATE OR REPLACE FUNCTION public.validate_simulation_taxes() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
DECLARE r jsonb;
BEGIN
 IF jsonb_typeof(NEW.tax_rules) <> 'array' OR jsonb_array_length(NEW.tax_rules) <> 6 OR (SELECT count(DISTINCT x->>'tax') FROM jsonb_array_elements(NEW.tax_rules) x) <> 6 THEN RAISE EXCEPTION 'Informe os seis tributos, sem duplicar componentes'; END IF;
 FOR r IN SELECT * FROM jsonb_array_elements(NEW.tax_rules) LOOP
 IF r->>'tax' IS NULL OR r->>'tax' NOT IN ('CBS','IBS','ICMS','ISS','IPI','IS') OR r->>'treatment' IS NULL OR r->>'treatment' NOT IN ('inherit','applicable','not_applicable','specific','zeroed') OR jsonb_typeof(r->'rate') IS DISTINCT FROM 'number' OR jsonb_typeof(r->'credit_rate') IS DISTINCT FROM 'number' THEN RAISE EXCEPTION 'Tributo inválido'; END IF;
 IF (r->>'rate')::numeric < 0 OR (r->>'rate')::numeric >= 100 OR (r->>'credit_rate')::numeric < 0 OR (r->>'credit_rate')::numeric >= 100 THEN RAISE EXCEPTION 'Alíquotas e créditos devem ser de 0 a menos de 100 por cento'; END IF;
 END LOOP;
 NEW.updated_at = now();
 RETURN NEW;
END;
$$;
CREATE TRIGGER pricing_simulations_validate BEFORE INSERT OR UPDATE ON public.pricing_simulations FOR EACH ROW EXECUTE FUNCTION public.validate_simulation_taxes();
DO $$ DECLARE definition text; field text; BEGIN
 SELECT pg_get_functiondef('public.save_product(uuid,uuid,jsonb,jsonb)'::regprocedure) INTO definition;
 FOREACH field IN ARRAY ARRAY['inbound_freight','ipi_cost','icms_st_cost','stock_quantity'] LOOP
 definition := replace(definition, '(p_data->>''' || field || ''')::numeric', 'coalesce((p_data->>''' || field || ''')::numeric,0)');
 END LOOP;
 EXECUTE definition;
END $$;