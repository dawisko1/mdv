# Adding a workspace capability

The workspace grows by mounting modules, not by extending its facade (ADR 015).
The steps, using `placement` as the worked example.

1. **Create the folder** under `src/domains/workspace/src/modules/<name>/` with
   the service, its tests, and an `index.ts`.

2. **Declare the contract** as an interface next to the service. It is what
   consumers see, so keep it in the domain's vocabulary — `Placement`, not
   `DragEvent`.

3. **Publish a token** in `src/tokens.ts` under `WorkspaceCapabilities`.

4. **Export the module** from the folder barrel:

   ```ts
   export const placementModule: WorkspaceModule<PlacementCapability> = {
     name: 'placement',
     capability: WorkspaceCapabilities.Placement,
     create: (context) => new PlacementService(context),
   }
   ```

5. **Add it** to `defaultWorkspaceModules` in `provider.ts`.

6. **Consume it** from a view with `useWorkspaceCapability(token)`.

## What a module may touch

`WorkspaceContext` is the whole of it: the store, the shared `DocumentOpener`,
the stream of saved documents, and `touched()` to ask for the return point to
be persisted. Coupling tightly to those is fine — they are inside the same
boundary. Anything belonging to another domain still needs a contract and the
container.

## Where the pointer stops

The 20 pixel edge rule lives in `placement-policy.ts` as a pure function over
plain numbers. The view measures the panel and reports a rectangle and a point;
the domain decides what that means. Keeping the split there is what makes the
rule testable without a browser and identical for every caller.

If you add a gesture, add it in `packages/workbench/src/dnd` and end it in a
capability call. Nothing below the workbench should learn what a drag is.

## Two tabs, one document

Tabs address a document by identifier and share one buffer, so two views cannot
diverge. The `sync` module handles the remaining case — a save that changes
what is stored, such as formatting on save — by bringing that buffer to the
written text before `save` resolves, and announcing the revision.

When adding anything that writes a document, publish through the facade's
`saved` stream rather than patching buffers directly, or the views will drift.
