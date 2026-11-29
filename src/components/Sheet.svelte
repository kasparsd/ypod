<script>
  // A native <dialog> driven by `open`. Its content exists only while open.
  let { open = false, title, onclose, children } = $props();
  let dialog = $state();

  $effect(() => {
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  });
</script>

<dialog bind:this={dialog} aria-labelledby="sheet-title" onclose={() => onclose?.()}>
  {#if open}
    <div class="sheet">
      <div class="sheet-head">
        <h2 id="sheet-title">{title}</h2>
        <button type="button" class="icon-btn" aria-label="Close" onclick={() => dialog.close()}>
          <svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
        </button>
      </div>
      {@render children()}
    </div>
  {/if}
</dialog>
