import { createFileRoute } from '@tanstack/react-router';
import { CatalogPage } from '@/components/catalog-page';
import { pageHead } from '@/lib/metadata';
export const Route=createFileRoute('/canais')({head:()=>pageHead('Canais de venda','Gerencie comissões, tarifas, impostos, embalagem e logística padrão por canal de venda.'),component:()=> <CatalogPage kind="channel"/>});
