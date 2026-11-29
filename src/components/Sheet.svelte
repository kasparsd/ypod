<script>
  // A native <dialog> docked to the bottom edge, driven by `open`. Its content exists only while open.
  import Icon from "./Icon.svelte";

  let { open = false, title, onclose, children } = $props();
  let dialog = $state();

  $effect(() => {
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  });
</script>

<!-- A tap on the backdrop (the dialog element itself, outside its content) closes the sheet; Escape is built in. -->
<dialog
  bind:this={dialog}
  aria-labelledby="sheet-title"
  onclose={() => onclose?.()}
  onclick={(event) => event.target === dialog && dialog.close()}
>
  {#if open}
    <div class="sheet">
      <div class="row title">
        <h2 id="sheet-title">{title}</h2>
        <button type="button" class="bare" aria-label="Close" onclick={() => dialog.close()}>
          <Icon name="close" />
        </button>
      </div>
      {@render children()}
    </div>
  {/if}
</dialog>
