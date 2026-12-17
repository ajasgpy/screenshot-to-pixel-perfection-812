CREATE TABLE public.acquisitions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
 product_id uuid NOT NULL, operation_date date NOT NULL DEFAULT CURRENT_DATE, quantity numeric NOT NULL DEFAULT 0, unit_amount numeric NOT NULL DEFAULT 0,
 freight numeric NOT NULL DEFAULT 0, other_expenses numeric NOT NULL DEFAULT 0, tax_entries jsonb NOT NULL DEFAULT '[]', notes text NOT NULL DEFAULT '',
 status text NOT NULL DEFAULT 'draft', product_name text NOT NULL DEFAULT '', gross_amount numeric NOT NULL DEFAULT 0, tax_amount numeric NOT NULL DEFAULT 0,
 total_amount numeric NOT NULL DEFAULT 0, actual_unit_cost numeric NOT NULL DEFAULT 0,
 confirmed_at timestamptz, confirmed_by uuid, cancelled_at timestamptz, cancellation_reason text NOT NULL DEFAULT '',
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY (tenant_id,product_id) REFERENCES public.products(tenant_id,id), CHECK (status IN ('draft','deferred','cancelled')),
 CHECK(quantity>=0 AND unit_amount>=0 AND freight>=0 AND other_expenses>=0), CHECK(char_length(notes)<=2000)
);
CREATE TABLE public.sales (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
 product_id uuid NOT NULL, channel_id uuid, operation_date date NOT NULL DEFAULT CURRENT_DATE, quantity numeric NOT NULL DEFAULT 0, unit_amount numeric NOT NULL DEFAULT 0,
 unit_cost numeric NOT NULL DEFAULT 0, discount numeric NOT NULL DEFAULT 0, fee numeric NOT NULL DEFAULT 0, packaging numeric NOT NULL DEFAULT 0,
 freight numeric NOT NULL DEFAULT 0, other_expenses numeric NOT NULL DEFAULT 0, tax_entries jsonb NOT NULL DEFAULT '[]', notes text NOT NULL DEFAULT '',
 status text NOT NULL DEFAULT 'draft', product_name text NOT NULL DEFAULT '', channel_name text NOT NULL DEFAULT '',
 gross_amount numeric NOT NULL DEFAULT 0, tax_amount numeric NOT NULL DEFAULT 0, deductions numeric NOT NULL DEFAULT 0,
 net_amount numeric NOT NULL DEFAULT 0, merchandise_cost numeric NOT NULL DEFAULT 0, result_amount numeric NOT NULL DEFAULT 0, margin numeric NOT NULL DEFAULT 0,
 simulation_snapshot jsonb, confirmed_at timestamptz, confirmed_by uuid, cancelled_at timestamptz, cancellation_reason text NOT NULL DEFAULT '',
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY (tenant_id,product_id) REFERENCES public.products(tenant_id,id), FOREIGN KEY(tenant_id,channel_id) REFERENCES public.sales_channels(tenant_id,id),
 CHECK(status IN ('draft','deferred','cancelled')), CHECK(quantity>=0 AND unit_amount>=0 AND unit_cost>=0 AND discount>=0 AND fee>=0 AND packaging>=0 AND freight>=0 AND other_expenses>=0), CHECK(char_length(notes)<=2000)
);
CREATE TABLE public.operation_events (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
 operation_id uuid NOT NULL, kind text NOT NULL CHECK(kind IN ('acquisition','sale')), action text NOT NULL,
 actor_id uuid, occurred_at timestamptz NOT NULL DEFAULT now(), before_record jsonb, after_record jsonb NOT NULL
);
GRANT SELECT ON public.acquisitions,public.sales,public.operation_events TO authenticated;
GRANT INSERT(tenant_id,product_id,operation_date,quantity,unit_amount,freight,other_expenses,tax_entries,notes) ON public.acquisitions TO authenticated;
GRANT UPDATE(product_id,operation_date,quantity,unit_amount,freight,other_expenses,tax_entries,notes) ON public.acquisitions TO authenticated;
GRANT INSERT(tenant_id,product_id,channel_id,operation_date,quantity,unit_amount,unit_cost,discount,fee,packaging,freight,other_expenses,tax_entries,notes) ON public.sales TO authenticated;
GRANT UPDATE(product_id,channel_id,operation_date,quantity,unit_amount,unit_cost,discount,fee,packaging,freight,other_expenses,tax_entries,notes) ON public.sales TO authenticated;
GRANT ALL ON public.acquisitions,public.sales,public.operation_events TO service_role;
ALTER TABLE public.acquisitions ENABLE ROW LEVEL SECURITY; ALTER TABLE public.sales ENABLE ROW LEVEL SECURITY; ALTER TABLE public.operation_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY acquisitions_read ON public.acquisitions FOR SELECT TO authenticated USING(tenant_id IN(SELECT tenant_id FROM public.tenant_members WHERE user_id=(SELECT auth.uid())));
CREATE POLICY acquisitions_insert ON public.acquisitions FOR INSERT TO authenticated WITH CHECK(tenant_id IN(SELECT tenant_id FROM public.tenant_members WHERE user_id=(SELECT auth.uid()) AND role='owner') AND status='draft');
CREATE POLICY acquisitions_update ON public.acquisitions FOR UPDATE TO authenticated USING(tenant_id IN(SELECT tenant_id FROM public.tenant_members WHERE user_id=(SELECT auth.uid()) AND role='owner') AND status='draft') WITH CHECK(tenant_id IN(SELECT tenant_id FROM public.tenant_members WHERE user_id=(SELECT auth.uid()) AND role='owner') AND status='draft');
CREATE POLICY sales_read ON public.sales FOR SELECT TO authenticated USING(tenant_id IN(SELECT tenant_id FROM public.tenant_members WHERE user_id=(SELECT auth.uid())));
CREATE POLICY sales_insert ON public.sales FOR INSERT TO authenticated WITH CHECK(tenant_id IN(SELECT tenant_id FROM public.tenant_members WHERE user_id=(SELECT auth.uid()) AND role='owner') AND status='draft');
CREATE POLICY sales_update ON public.sales FOR UPDATE TO authenticated USING(tenant_id IN(SELECT tenant_id FROM public.tenant_members WHERE user_id=(SELECT auth.uid()) AND role='owner') AND status='draft') WITH CHECK(tenant_id IN(SELECT tenant_id FROM public.tenant_members WHERE user_id=(SELECT auth.uid()) AND role='owner') AND status='draft');
CREATE POLICY events_read ON public.operation_events FOR SELECT TO authenticated USING(tenant_id IN(SELECT tenant_id FROM public.tenant_members WHERE user_id=(SELECT auth.uid())));
CREATE INDEX acquisitions_tenant_date_idx ON public.acquisitions(tenant_id,operation_date DESC,id);
CREATE INDEX acquisitions_product_idx ON public.acquisitions(tenant_id,product_id);
CREATE INDEX sales_tenant_date_idx ON public.sales(tenant_id,operation_date DESC,id);
CREATE INDEX sales_product_idx ON public.sales(tenant_id,product_id);
CREATE INDEX sales_channel_idx ON public.sales(tenant_id,channel_id);
CREATE INDEX events_operation_idx ON public.operation_events(tenant_id,operation_id,occurred_at DESC,id);

CREATE FUNCTION public.validate_real_operation() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
DECLARE r jsonb; taxes numeric:=0; p text; c text;
BEGIN
 IF TG_OP='UPDATE' THEN
  IF NEW.tenant_id<>OLD.tenant_id OR NEW.id<>OLD.id THEN RAISE EXCEPTION 'A organização do lançamento não pode ser alterada'; END IF;
  IF OLD.status<>'draft' AND (to_jsonb(NEW)-ARRAY['status','cancelled_at','cancellation_reason']) IS DISTINCT FROM (to_jsonb(OLD)-ARRAY['status','cancelled_at','cancellation_reason']) THEN RAISE EXCEPTION 'Operação confirmada não pode ser editada'; END IF;
  IF OLD.status='cancelled' THEN RAISE EXCEPTION 'Operação cancelada não pode ser alterada'; END IF;
 END IF;
 IF NEW.operation_date < DATE '1900-01-01' THEN RAISE EXCEPTION 'Informe uma data válida'; END IF;
 IF NEW.status='deferred' AND (NEW.quantity<=0 OR NEW.operation_date>CURRENT_DATE) THEN RAISE EXCEPTION 'Para deferir, quantidade deve ser maior que zero e data não pode ser futura'; END IF;
 IF TG_OP='UPDATE' AND OLD.status='deferred' AND NEW.status='cancelled' THEN RETURN NEW; END IF;
 IF jsonb_typeof(NEW.tax_entries)<>'array' OR jsonb_array_length(NEW.tax_entries)<>6 OR (SELECT count(DISTINCT x->>'tax') FROM jsonb_array_elements(NEW.tax_entries) x)<>6 THEN RAISE EXCEPTION 'Informe os seis componentes tributários'; END IF;
 FOR r IN SELECT * FROM jsonb_array_elements(NEW.tax_entries) LOOP
  IF r->>'tax' IS NULL OR r->>'tax' NOT IN('CBS','IBS','ICMS','ISS','IPI','IS') OR r->>'treatment' IS NULL OR r->>'treatment' NOT IN('applicable','not_applicable','zeroed') OR jsonb_typeof(r->'amount') IS DISTINCT FROM 'number' OR jsonb_typeof(r->'credit') IS DISTINCT FROM 'number' THEN RAISE EXCEPTION 'Tributo inválido'; END IF;
  IF (r->>'amount')::numeric<0 OR (r->>'credit')::numeric<0 OR (r->>'credit')::numeric>(r->>'amount')::numeric THEN RAISE EXCEPTION 'Valores tributários devem ser positivos e crédito não pode superar o débito'; END IF;
  IF r->>'treatment'='applicable' THEN taxes:=taxes+(r->>'amount')::numeric-(r->>'credit')::numeric; END IF;
 END LOOP;
 SELECT name INTO p FROM public.products WHERE tenant_id=NEW.tenant_id AND id=NEW.product_id;
 IF p IS NULL THEN RAISE EXCEPTION 'Produto não pertence à organização'; END IF;
 NEW.product_name:=p; NEW.gross_amount:=NEW.quantity*NEW.unit_amount; NEW.tax_amount:=taxes;
 IF TG_TABLE_NAME='acquisitions' THEN
  NEW.total_amount:=NEW.gross_amount+NEW.freight+NEW.other_expenses+taxes;
  NEW.actual_unit_cost:=CASE WHEN NEW.quantity>0 THEN NEW.total_amount/NEW.quantity ELSE 0 END;
 ELSE
  IF NEW.discount>NEW.gross_amount THEN RAISE EXCEPTION 'O desconto não pode superar o valor bruto'; END IF;
  IF NEW.channel_id IS NOT NULL THEN SELECT name INTO c FROM public.sales_channels WHERE tenant_id=NEW.tenant_id AND id=NEW.channel_id; IF c IS NULL THEN RAISE EXCEPTION 'Canal não pertence à organização'; END IF; END IF;
  NEW.channel_name:=coalesce(c,'Sem canal'); NEW.deductions:=NEW.discount+NEW.fee+NEW.packaging+NEW.freight+NEW.other_expenses+taxes;
  NEW.net_amount:=NEW.gross_amount-NEW.deductions; NEW.merchandise_cost:=NEW.quantity*NEW.unit_cost;
  NEW.result_amount:=NEW.net_amount-NEW.merchandise_cost;
  NEW.margin:=CASE WHEN NEW.gross_amount-NEW.discount>0 THEN NEW.result_amount/(NEW.gross_amount-NEW.discount)*100 ELSE 0 END;
 END IF;
 NEW.updated_at:=now(); RETURN NEW;
END $$;
CREATE TRIGGER acquisitions_validate BEFORE INSERT OR UPDATE ON public.acquisitions FOR EACH ROW EXECUTE FUNCTION public.validate_real_operation();
CREATE TRIGGER sales_validate BEFORE INSERT OR UPDATE ON public.sales FOR EACH ROW EXECUTE FUNCTION public.validate_real_operation();
CREATE FUNCTION public.audit_real_operation() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN INSERT INTO public.operation_events(tenant_id,operation_id,kind,action,actor_id,before_record,after_record) VALUES(NEW.tenant_id,NEW.id,CASE WHEN TG_TABLE_NAME='acquisitions' THEN 'acquisition' ELSE 'sale' END,CASE WHEN TG_OP='INSERT' THEN 'created' WHEN OLD.status IS DISTINCT FROM NEW.status THEN NEW.status ELSE 'edited' END,(SELECT auth.uid()),CASE WHEN TG_OP='UPDATE' THEN to_jsonb(OLD) ELSE NULL END,to_jsonb(NEW)); RETURN NEW; END $$;
REVOKE EXECUTE ON FUNCTION public.audit_real_operation() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER acquisitions_audit AFTER INSERT OR UPDATE ON public.acquisitions FOR EACH ROW EXECUTE FUNCTION public.audit_real_operation();
CREATE TRIGGER sales_audit AFTER INSERT OR UPDATE ON public.sales FOR EACH ROW EXECUTE FUNCTION public.audit_real_operation();

CREATE FUNCTION public.sale_simulation_snapshot(p_tenant uuid,p_product uuid,p_channel uuid) RETURNS jsonb LANGUAGE plpgsql SET search_path=public AS $$
DECLARE s public.pricing_simulations; p public.products; r record; taxes numeric:=0; rate numeric; credit numeric; treatment text; cost numeric; fixed numeric; pct numeric; price numeric; profit numeric;
BEGIN
 SELECT * INTO s FROM public.pricing_simulations WHERE tenant_id=p_tenant AND product_id=p_product AND channel_id=p_channel;
 IF NOT FOUND THEN RETURN NULL; END IF;
 SELECT * INTO p FROM public.products WHERE tenant_id=p_tenant AND id=p_product;
 FOR r IN SELECT t.tax,t.treatment,t.rate,t.credit_rate,pr.treatment AS item_treatment,pr.rate AS item_rate,pr.credit_rate AS item_credit,sc.value AS scenario_rule FROM public.tenant_tax_profiles t LEFT JOIN public.product_tax_rules pr ON pr.tenant_id=t.tenant_id AND pr.product_id=p_product AND pr.tax=t.tax LEFT JOIN LATERAL(SELECT value FROM jsonb_array_elements(s.tax_rules) WHERE value->>'tax'=t.tax) sc ON true WHERE t.tenant_id=p_tenant LOOP
  treatment:=r.treatment; rate:=r.rate; credit:=r.credit_rate;
  IF r.item_treatment IS NOT NULL AND r.item_treatment<>'inherit' THEN treatment:=r.item_treatment; rate:=r.item_rate; credit:=r.item_credit; END IF;
  IF r.scenario_rule IS NOT NULL AND r.scenario_rule->>'treatment'<>'inherit' THEN treatment:=r.scenario_rule->>'treatment'; rate:=(r.scenario_rule->>'rate')::numeric; credit:=(r.scenario_rule->>'credit_rate')::numeric; END IF;
  IF treatment NOT IN('not_applicable','zeroed') THEN taxes:=taxes+greatest(0,rate-credit); END IF;
 END LOOP;
 cost:=p.base_cost+p.inbound_freight+p.ipi_cost+p.icms_st_cost+p.additional_cost;
 fixed:=(s.fixed_fee+s.packaging_cost+s.logistics_cost+s.other_expenses)/s.units_per_order;
 pct:=s.commission_rate+s.channel_tax_rate+taxes;
 IF pct+s.desired_margin>=100 THEN RETURN jsonb_build_object('unavailable','Cenário sem projeção válida na confirmação'); END IF;
 price:=(cost+fixed)/(1-(pct+s.desired_margin)/100); profit:=price*(1-pct/100)-fixed-cost;
 RETURN jsonb_build_object('captured_at',now(),'simulation_id',s.id,'projected_price',price::text,'profit',profit::text,'margin',CASE WHEN price>0 THEN (profit/price*100)::text ELSE '0' END,'reference_price',s.reference_price::text,'parameters',to_jsonb(s),'acquisition',to_jsonb(p));
END $$;
REVOKE EXECUTE ON FUNCTION public.sale_simulation_snapshot(uuid,uuid,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.sale_simulation_snapshot(uuid,uuid,uuid) TO authenticated,service_role;

CREATE FUNCTION public.transition_operation(p_tenant uuid,p_kind text,p_id uuid,p_action text,p_confirm boolean,p_reason text DEFAULT '') RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE row_status text; row_product uuid; row_channel uuid;
BEGIN
 IF auth.uid() IS NULL OR NOT EXISTS(SELECT 1 FROM public.tenant_members WHERE tenant_id=p_tenant AND user_id=(SELECT auth.uid()) AND role='owner') THEN RAISE EXCEPTION 'Sem permissão para esta organização'; END IF;
 IF p_confirm IS DISTINCT FROM true THEN RAISE EXCEPTION 'Confirme explicitamente a operação'; END IF;
 IF p_kind NOT IN('acquisition','sale') OR p_action NOT IN('deferred','cancelled') THEN RAISE EXCEPTION 'Ação inválida'; END IF;
 IF p_kind='acquisition' THEN SELECT status,product_id INTO row_status,row_product FROM public.acquisitions WHERE tenant_id=p_tenant AND id=p_id FOR UPDATE;
 ELSE SELECT status,product_id,channel_id INTO row_status,row_product,row_channel FROM public.sales WHERE tenant_id=p_tenant AND id=p_id FOR UPDATE; END IF;
 IF row_status IS NULL THEN RAISE EXCEPTION 'Operação não encontrada'; END IF;
 IF row_status='cancelled' OR (p_action='deferred' AND row_status<>'draft') THEN RAISE EXCEPTION 'Operação já confirmada ou cancelada'; END IF;
 IF p_action='cancelled' AND char_length(trim(p_reason))<3 THEN RAISE EXCEPTION 'Informe o motivo do cancelamento'; END IF;
 IF char_length(p_reason)>500 THEN RAISE EXCEPTION 'Motivo muito longo'; END IF;
 IF p_kind='acquisition' THEN
  IF p_action='deferred' THEN UPDATE public.acquisitions SET status='deferred',confirmed_at=now(),confirmed_by=(SELECT auth.uid()) WHERE tenant_id=p_tenant AND id=p_id;
  ELSE UPDATE public.acquisitions SET status='cancelled',cancelled_at=now(),cancellation_reason=trim(p_reason) WHERE tenant_id=p_tenant AND id=p_id; END IF;
 ELSE
  IF p_action='deferred' THEN UPDATE public.sales SET status='deferred',confirmed_at=now(),confirmed_by=(SELECT auth.uid()),simulation_snapshot=public.sale_simulation_snapshot(p_tenant,row_product,row_channel) WHERE tenant_id=p_tenant AND id=p_id;
  ELSE UPDATE public.sales SET status='cancelled',cancelled_at=now(),cancellation_reason=trim(p_reason) WHERE tenant_id=p_tenant AND id=p_id; END IF;
 END IF;
 RETURN p_id;
END $$;
REVOKE EXECUTE ON FUNCTION public.transition_operation(uuid,text,uuid,text,boolean,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.transition_operation(uuid,text,uuid,text,boolean,text) TO authenticated,service_role;

CREATE FUNCTION public.operation_totals(p_tenant uuid,p_kind text,p_product uuid DEFAULT NULL,p_channel uuid DEFAULT NULL,p_from date DEFAULT NULL,p_to date DEFAULT NULL) RETURNS jsonb LANGUAGE plpgsql SET search_path=public AS $$
DECLARE result jsonb;
BEGIN
 IF p_kind='acquisition' THEN SELECT jsonb_build_object('count',count(*),'quantity',coalesce(sum(quantity),0)::text,'total',coalesce(sum(total_amount),0)::text,'gross',coalesce(sum(gross_amount),0)::text,'result','0') INTO result FROM public.acquisitions WHERE tenant_id=p_tenant AND status='deferred' AND (p_product IS NULL OR product_id=p_product) AND (p_from IS NULL OR operation_date>=p_from) AND (p_to IS NULL OR operation_date<=p_to);
 ELSE SELECT jsonb_build_object('count',count(*),'quantity',coalesce(sum(quantity),0)::text,'total',coalesce(sum(net_amount),0)::text,'gross',coalesce(sum(gross_amount),0)::text,'result',coalesce(sum(result_amount),0)::text) INTO result FROM public.sales WHERE tenant_id=p_tenant AND status='deferred' AND (p_product IS NULL OR product_id=p_product) AND (p_channel IS NULL OR channel_id=p_channel) AND (p_from IS NULL OR operation_date>=p_from) AND (p_to IS NULL OR operation_date<=p_to); END IF;
 RETURN result;
END $$;
REVOKE EXECUTE ON FUNCTION public.operation_totals(uuid,text,uuid,uuid,date,date) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.operation_totals(uuid,text,uuid,uuid,date,date) TO authenticated,service_role;