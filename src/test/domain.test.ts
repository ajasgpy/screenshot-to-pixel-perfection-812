import { describe,expect,it } from 'vitest';
import { channelSchema,productSchema,percentage,taxSchema,organizationSchema } from '@/lib/domain';
const channel={name:'Loja física',kind:'physical',commission_rate:12.5,fixed_fee:2.35,tax_rate:0,packaging_cost:1.25,logistics_cost:0,active:true};
const product={name:'Produto',sku:'P-001',ean:'',unit:'UN',base_cost:12.34,additional_cost:0,inbound_freight:0,ipi_cost:0,icms_st_cost:0,stock_quantity:0,supplier_name:'',active:true};
describe('Regras da Etapa 1',()=>{
 it('exige apenas o nome para iniciar uma organização',()=>{expect(organizationSchema.safeParse({name:'Minha empresa'}).success).toBe(true);expect(organizationSchema.safeParse({name:' '}).success).toBe(false);});
 it('rejeita percentuais de 100% ou superiores',()=>{expect(percentage.safeParse(100).success).toBe(false);expect(percentage.safeParse(101).success).toBe(false);expect(percentage.safeParse(99.9999).success).toBe(true);});
 it('não permite custos negativos no canal',()=>{expect(channelSchema.safeParse({...channel,fixed_fee:-0.01}).success).toBe(false);expect(channelSchema.safeParse({...channel,packaging_cost:-1}).success).toBe(false);expect(channelSchema.safeParse({...channel,logistics_cost:-1}).success).toBe(false);});
 it('preserva valores monetários com centavos',()=>{expect(channelSchema.parse(channel).fixed_fee).toBe(2.35);expect(productSchema.parse(product).base_cost).toBe(12.34);});
 it('rejeita custos negativos no produto',()=>{expect(productSchema.safeParse({...product,base_cost:-1}).success).toBe(false);expect(productSchema.safeParse({...product,additional_cost:-1}).success).toBe(false);});
 it('valida o formato do EAN e aceita ausência opcional',()=>{expect(productSchema.safeParse({...product,ean:'abc'}).success).toBe(false);expect(productSchema.safeParse({...product,ean:'12345'}).success).toBe(false);expect(productSchema.safeParse({...product,ean:'7891234567890'}).success).toBe(true);expect(productSchema.safeParse(product).success).toBe(true);});
 it('permite tributação configurável sem alíquota forçada',()=>{for(const tax of ['CBS','IBS','ICMS','ISS','IPI','IS'])expect(taxSchema.safeParse({tax,treatment:'not_applicable',rate:0,credit_rate:0}).success).toBe(true);expect(taxSchema.safeParse({tax:'CBS',treatment:'specific',rate:3.5,credit_rate:1.2}).success).toBe(true);});
 it('rejeita alíquotas e créditos inválidos',()=>{expect(taxSchema.safeParse({tax:'IBS',treatment:'applicable',rate:100,credit_rate:0}).success).toBe(false);expect(taxSchema.safeParse({tax:'IBS',treatment:'specific',rate:1,credit_rate:-1}).success).toBe(false);});
});
