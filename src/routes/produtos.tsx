import { createFileRoute } from '@tanstack/react-router';
import { CatalogPage } from '@/components/catalog-page';
import { pageHead } from '@/lib/metadata';
export const Route=createFileRoute('/produtos')({head:()=>pageHead('Produtos','Cadastre identificação, unidades, códigos, custos e parâmetros tributários dos seus produtos.'),component:()=> <CatalogPage kind="product"/>});
