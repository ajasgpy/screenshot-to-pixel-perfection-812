<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `get_connector_setup_url` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Application architecture
- Keep the shared workspace provider and navigation shell in the root route so every page uses one identity subscription and consistent tenant selection.
- Keep application data tenant-scoped in both queries and PostgreSQL RLS; roles live in membership rows, never editable profiles.
- Create organizations only through the authenticated create_tenant transaction to prevent self-enrollment in existing organizations.
- Save products and item taxes together through the RLS-preserving save_product transaction to prevent partial records.
- Keep public pages as empty app shells until sign-in; private queries are enabled only for authenticated users and a selected tenant.
- Keep financial values in PostgreSQL numeric columns and validate inputs through shared schemas to prevent invalid percentages and costs.

- Keep the pricing engine in src/lib/pricing.ts with decimal arithmetic; round only display values so reverse pricing and comparisons remain consistent.
- Persist product-channel assumptions only in tenant-scoped pricing_simulations, never update sales_channels from a scenario; defaults are copied on add and explicitly restored.
- Resolve tax inheritance organization → product → scenario; zeroed and not-applicable taxes contribute neither debit nor credit, and model credits on sale price capped at the component debit.
- Treat all scenario fixed expenses as per-order amounts divided by units_per_order; acquisition is per-unit and stock is a simulation premise, not a consolidated ledger.
