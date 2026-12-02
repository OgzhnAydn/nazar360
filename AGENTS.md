<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

## Application architecture
- Apply the shared appearance toggle through global semantic tokens and a document theme attribute; store only this UI preference locally so appearance stays consistent without a backend.
- Keep the customer overview on the index route and the detailed monitoring workspace on /tehditler, using browser-only sample interactions; separate summary and investigation so customers can prioritize without list clutter. No real monitoring or reports are implied without an integrated service.
- Use semantic global design tokens and the shared Button for monitoring controls to keep the workspace visually consistent.
- Keep observation selection, list filters, and secondary map in one workspace so address details always correspond to the selected observation.

- Share the customer shell and brand data across content routes so navigation and customer identity stay consistent.
- Keep primary navigation focused on overview, threats, actions and reports; expose technical channels and action subpages through contextual navigation while preserving their URLs so customers retain access without a crowded menu.
- Serve the approved technical PDF from one canonical public report URL so every customer-facing report action opens the same document.
- Keep PDF metadata and delivery inventories aligned with the served report; reference frameworks without implying certification, and separate source cutoffs from observation timestamps to prevent unsupported evidence claims.
